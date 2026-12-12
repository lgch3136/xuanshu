import { timingSafeEqual } from 'node:crypto';

import { isCodexProvider, type AiProviderChoice } from './provider-options';

const ACCESS_COOKIE = 'xuanshu-ai-access';
const RATE_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 10;
const MAX_RATE_KEYS = 1024;
const MAX_ACTIVE_REQUESTS = 2;
const MAX_ACTIVE_CODEX_REQUESTS = 1;
const requestTimes = new Map<string, number[]>();
let activeRequests = 0;
let activeCodexRequests = 0;

export const AI_PRIVATE_HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
} as const;

function parseCookies(header: string | null) {
  const cookies = new Map<string, string>();
  for (const entry of (header ?? '').split(';')) {
    const index = entry.indexOf('=');
    if (index < 0) continue;
    try {
      cookies.set(entry.slice(0, index).trim(), decodeURIComponent(entry.slice(index + 1).trim()));
    } catch {
      // Ignore malformed cookie values without breaking unrelated access cookies.
    }
  }
  return cookies;
}

export function matchesAiAccessToken(token: string) {
  const expected = process.env.XUANSHU_AI_ACCESS_TOKEN?.trim();
  if (!expected || !token) return false;
  const actualBytes = Buffer.from(token);
  const expectedBytes = Buffer.from(expected);
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes);
}

function firstForwarded(request: Request, header: string) {
  return request.headers.get(header)?.split(',', 1)[0].trim();
}

export function aiRequestProtocol(request: Request) {
  const direct = new URL(request.url).protocol;
  const forwarded = firstForwarded(request, 'x-forwarded-proto')?.toLowerCase();
  // A TLS-terminating proxy can upgrade the public scheme, never downgrade direct TLS.
  if (direct === 'https:' || !forwarded) return direct;
  return forwarded === 'https' || forwarded === 'http' ? forwarded + ':' : null;
}

function isSameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin || !/^https?:\/\/[^\\/?#@,\s]+$/i.test(origin)) return false;
  try {
    const protocol = aiRequestProtocol(request);
    if (protocol !== 'http:' && protocol !== 'https:') return false;
    const requestHost = firstForwarded(request, 'x-forwarded-host')
      || request.headers.get('host')?.trim()
      || new URL(request.url).host;
    if (/[\\/?#@,\s]/.test(requestHost)) return false;
    return new URL(origin).origin === new URL(protocol + '//' + requestHost).origin;
  } catch {
    return false;
  }
}

export function hasCodexAccess(request: Request) {
  const actual = parseCookies(request.headers.get('cookie')).get(ACCESS_COOKIE) ?? '';
  return matchesAiAccessToken(actual);
}

function clientKey(request: Request, provider: AiProviderChoice | 'local') {
  const client = firstForwarded(request, 'x-forwarded-for') || request.headers.get('user-agent') || 'local';
  return client.slice(0, 80) + ':' + provider;
}

function consumeRateSlot(key: string) {
  const now = Date.now();
  // Reinsert on admission so the oldest last-use times are always at the front.
  for (const [client, times] of requestTimes) {
    if (now - times[times.length - 1] < RATE_WINDOW_MS) break;
    requestTimes.delete(client);
  }
  const previous = requestTimes.get(key);
  if (!previous && requestTimes.size >= MAX_RATE_KEYS) return false;
  const recent = (previous ?? []).filter(time => now - time < RATE_WINDOW_MS);
  if (recent.length >= MAX_REQUESTS_PER_WINDOW) return false;
  recent.push(now);
  requestTimes.delete(key);
  requestTimes.set(key, recent);
  return true;
}

function denied(message: string, status: number, code: string) {
  return new Response(message, {
    status,
    headers: {
      ...AI_PRIVATE_HEADERS,
      'Content-Type': 'text/plain; charset=utf-8',
      'X-AI-Error': code,
    },
  });
}

function bindStreamRelease<T>(source: ReadableStream<T>, signal: AbortSignal, release: () => void) {
  const reader = source.getReader();
  let controller: ReadableStreamDefaultController<T>;
  let finished = false;
  let reading = false;
  let sourceClosed = false;

  const finish = () => {
    if (finished) return;
    finished = true;
    signal.removeEventListener('abort', abort);
    release();
    reader.releaseLock();
  };
  const close = () => {
    if (finished || reading) return;
    controller.close();
    finish();
  };
  const fail = (error: unknown) => {
    if (finished) return;
    controller.error(error);
    finish();
  };
  const cancel = (reason?: unknown) => {
    if (finished) return;
    const cancellation = reader.cancel(reason);
    finish();
    return cancellation;
  };
  const abort = () => {
    if (finished) return;
    controller.error(signal.reason);
    void cancel(signal.reason)?.catch(() => undefined);
  };

  const stream = new ReadableStream<T>({
    start(value) { controller = value; },
    async pull() {
      reading = true;
      try {
        const { done, value } = await reader.read();
        if (finished) return;
        if (done) sourceClosed = true;
        else controller.enqueue(value);
      } catch (error) {
        fail(error);
      } finally {
        reading = false;
        if (sourceClosed) close();
      }
    },
    cancel,
  }, { highWaterMark: 0 });

  // Observe idle streams, but let an in-flight read deliver its final chunk first.
  void reader.closed.then(() => {
    sourceClosed = true;
    close();
  }, fail);
  signal.addEventListener('abort', abort, { once: true });
  if (signal.aborted) abort();
  return stream;
}

export async function readBoundedJson(request: Request, maxBytes = 128_000) {
  const declaredLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    return { ok: false, error: denied('请求内容过长', 413, 'request-too-large') } as const;
  }

  const reader = request.body?.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let receivedBytes = 0;
  if (reader) {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      receivedBytes += value.byteLength;
      if (receivedBytes > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return { ok: false, error: denied('请求内容过长', 413, 'request-too-large') } as const;
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  }

  try {
    return { ok: true, value: JSON.parse(text) as unknown } as const;
  } catch {
    return { ok: false, error: denied('请求格式不正确', 400, 'invalid-json') } as const;
  }
}

export async function withAiRequestGuard<T>(
  request: Request,
  provider: AiProviderChoice | 'local',
  task: () => Promise<T>,
): Promise<{ value: T } | { error: Response }> {
  if (!isSameOrigin(request)) {
    return { error: denied('智能解读只接受当前页面发起的请求', 403, 'same-origin-required') };
  }
  if (isCodexProvider(provider) && !hasCodexAccess(request)) {
    return { error: denied('这台设备还没有 GPT 使用权限，请在 Mac 上通过玄枢开关复制手机地址，并用当前设备打开一次', 403, 'codex-access-required') };
  }
  if (!consumeRateSlot(clientKey(request, provider))) {
    return { error: denied('请求较频繁，请稍后再试', 429, 'rate-limited') };
  }

  const codex = isCodexProvider(provider);
  if (activeRequests >= MAX_ACTIVE_REQUESTS || (codex && activeCodexRequests >= MAX_ACTIVE_CODEX_REQUESTS)) {
    return { error: denied('智能解读正在处理上一条问题，请稍后再试', 429, 'provider-busy') };
  }

  activeRequests += 1;
  if (codex) activeCodexRequests += 1;
  let released = false;
  let streamOwnsRelease = false;
  const release = () => {
    if (released) return;
    released = true;
    request.signal.removeEventListener('abort', release);
    activeRequests -= 1;
    if (codex) activeCodexRequests -= 1;
  };
  request.signal.addEventListener('abort', release, { once: true });
  if (request.signal.aborted) release();

  try {
    const value = await task();
    if (value !== null && typeof value === 'object' && 'stream' in value && value.stream instanceof ReadableStream) {
      const guardedValue = { ...value, stream: bindStreamRelease(value.stream, request.signal, release) };
      streamOwnsRelease = true;
      return { value: guardedValue };
    }
    return { value };
  } finally {
    if (!streamOwnsRelease) release();
  }
}

export const AI_ACCESS_COOKIE = ACCESS_COOKIE;
