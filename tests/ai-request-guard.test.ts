import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

import type { AiStreamResult } from '../lib/ai/openai-compatible';
import type { AiProviderChoice } from '../lib/ai/provider-options';

const token = 'guard-test-token';
let guard: typeof import('../lib/ai/request-guard');
let requestNumber = 0;

beforeEach(async () => {
  vi.resetModules();
  vi.stubEnv('XUANSHU_AI_ACCESS_TOKEN', token);
  guard = await import('../lib/ai/request-guard');
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

function request(signal?: AbortSignal, cookie = `xuanshu-ai-access=${token}`) {
  return new Request('http://localhost:3000/api/interpret', {
    method: 'POST',
    signal,
    headers: {
      Origin: 'http://localhost:3000',
      Cookie: cookie,
      'User-Agent': `request-guard-test-${++requestNumber}`,
    },
  });
}

function controlledStream(cancel = vi.fn()) {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const stream = new ReadableStream<Uint8Array>({
    start(value) { controller = value; },
    cancel,
  }, { highWaterMark: 0 });
  return { stream, controller, cancel };
}

async function guardedStream(
  source = controlledStream(),
  signal?: AbortSignal,
  provider: AiProviderChoice = 'codex',
) {
  const value: AiStreamResult = { stream: source.stream, provider, model: 'test-model' };
  const result = await guard.withAiRequestGuard(request(signal), provider, async () => value);
  if ('error' in result) throw new Error(`Unexpected rejection: ${result.error.headers.get('X-AI-Error')}`);
  return result.value.stream;
}

async function expectBusy(provider: AiProviderChoice = 'codex') {
  const task = vi.fn(async () => null);
  const result = await guard.withAiRequestGuard(request(), provider, task);
  expect('error' in result && result.error.status).toBe(429);
  expect('error' in result && result.error.headers.get('X-AI-Error')).toBe('provider-busy');
  expect(task).not.toHaveBeenCalled();
}

async function expectReleasedOnce(lateEvent = () => {}) {
  const codex = await guardedStream();
  const deepseek = await guardedStream(controlledStream(), undefined, 'deepseek');
  try {
    lateEvent();
    await expectBusy();
    await expectBusy('deepseek');
  } finally {
    await codex.cancel();
    await deepseek.cancel();
  }
}

describe('AI origin and rate limits', () => {
  function phoneRequest(origin: string, headers: Record<string, string> = {}) {
    const req = request();
    req.headers.set('host', 'phone.test:3000');
    req.headers.set('origin', origin);
    for (const [name, value] of Object.entries(headers)) req.headers.set(name, value);
    return req;
  }

  it('accepts the phone host and the external HTTPS origin of a reverse proxy', async () => {
    for (const req of [
      phoneRequest('http://phone.test:3000'),
      phoneRequest('https://phone.test', {
        'x-forwarded-host': 'PHONE.test:443, proxy.test',
        'x-forwarded-proto': 'https, http',
      }),
    ]) {
      expect(await guard.withAiRequestGuard(req, 'codex', async () => true)).toEqual({ value: true });
    }
  });

  it.each(['', 'null', 'https://phone.test:3000', 'http://phone.test:3001', 'http://other.test:3000'])(
    'requires a matching HTTP origin: %j', async origin => {
      const task = vi.fn(async () => null);
      const result = await guard.withAiRequestGuard(phoneRequest(origin), 'codex', task);
      expect('error' in result && result.error.headers.get('X-AI-Error')).toBe('same-origin-required');
      expect(task).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['x-forwarded-proto', 'unknown'],
    ['x-forwarded-host', 'phone.test:3000/path'],
  ])('rejects malformed %s without running a task', async (name, value) => {
    const req = phoneRequest('http://phone.test:3000', { [name]: value });
    const task = vi.fn(async () => null);
    const result = await guard.withAiRequestGuard(req, 'codex', task);
    expect('error' in result && result.error.status).toBe(403);
    expect('error' in result && result.error.headers.get('Referrer-Policy')).toBe('no-referrer');
    expect('error' in result && result.error.headers.get('Cache-Control')).toBe('no-store');
    expect(task).not.toHaveBeenCalled();
  });

  it('still requires the Codex cookie on the correct HTTPS origin', async () => {
    const req = phoneRequest('https://phone.test', {
      'x-forwarded-host': 'phone.test', 'x-forwarded-proto': 'https', cookie: '',
    });
    const task = vi.fn(async () => null);
    const result = await guard.withAiRequestGuard(req, 'codex', task);
    expect('error' in result && result.error.headers.get('X-AI-Error')).toBe('codex-access-required');
    expect(task).not.toHaveBeenCalled();
  });

  it('keeps a rolling ten-request limit, separately per provider', async () => {
    vi.useFakeTimers();
    const req = request();
    const task = vi.fn(async () => true);
    for (let i = 0; i < 10; i++) {
      expect(await guard.withAiRequestGuard(req, 'codex', task)).toEqual({ value: true });
    }
    vi.advanceTimersByTime(59_999);
    const blocked = await guard.withAiRequestGuard(req, 'codex', task);
    expect('error' in blocked && blocked.error.headers.get('X-AI-Error')).toBe('rate-limited');
    expect(task).toHaveBeenCalledTimes(10);
    expect(await guard.withAiRequestGuard(req, 'deepseek', task)).toEqual({ value: true });
    vi.advanceTimersByTime(1);
    expect(await guard.withAiRequestGuard(req, 'codex', task)).toEqual({ value: true });
  });

  it('bounds active rate keys and reclaims expired ones without resetting recent clients', async () => {
    vi.useFakeTimers();
    const first = request();
    const task = vi.fn(async () => true);
    await guard.withAiRequestGuard(first, 'deepseek', task);
    for (let i = 1; i < 1024; i++) await guard.withAiRequestGuard(request(), 'deepseek', task);
    const newcomer = request();
    const full = await guard.withAiRequestGuard(newcomer, 'deepseek', task);
    expect('error' in full && full.error.status).toBe(429);
    expect(task).toHaveBeenCalledTimes(1024);
    vi.advanceTimersByTime(30_000);
    for (let i = 0; i < 9; i++) {
      expect(await guard.withAiRequestGuard(first, 'deepseek', task)).toEqual({ value: true });
    }
    vi.advanceTimersByTime(30_000);
    expect(await guard.withAiRequestGuard(newcomer, 'deepseek', task)).toEqual({ value: true });
    expect(await guard.withAiRequestGuard(first, 'deepseek', task)).toEqual({ value: true });
    const blocked = await guard.withAiRequestGuard(first, 'deepseek', task);
    expect('error' in blocked && blocked.error.headers.get('X-AI-Error')).toBe('rate-limited');
  });
});

describe('AI request guard stream lifecycle', () => {
  it('holds the Codex slot while an asynchronous stream is still producing', async () => {
    const source = controlledStream();
    const signal = new AbortController();
    const reader = (await guardedStream(source, signal.signal)).getReader();
    const firstRead = reader.read();
    await expectBusy();

    const chunk = new TextEncoder().encode('first chunk');
    source.controller.enqueue(chunk);
    expect(await firstRead).toEqual({ done: false, value: chunk });
    const lastRead = reader.read();
    await expectBusy();
    source.controller.close();
    expect(await lastRead).toEqual({ done: true, value: undefined });
    expect(source.stream.locked).toBe(false);
    await expectReleasedOnce(() => signal.abort('late abort'));
  });

  it('enforces the shared two-request limit across providers', async () => {
    const codex = await guardedStream();
    const deepseek = await guardedStream(controlledStream(), undefined, 'deepseek');
    await expectBusy('deepseek');
    await codex.cancel();
    const replacement = await guardedStream(controlledStream(), undefined, 'deepseek');
    await expectBusy('deepseek');
    await deepseek.cancel();
    await replacement.cancel();
    await expectReleasedOnce();
  });

  it('forwards only requested chunks and preserves stream metadata and generic types', async () => {
    const chunk = new Uint8Array([1, 2, 3]);
    const pull = vi.fn((controller: ReadableStreamDefaultController<Uint8Array>) => controller.enqueue(chunk));
    const source = new ReadableStream<Uint8Array>({ pull }, { highWaterMark: 0 });
    const value = Object.freeze({ stream: source, provider: 'codex', model: 'test-model', extra: { id: 1 } });
    const result = await guard.withAiRequestGuard(request(), 'codex', async () => value);
    expectTypeOf(result).toEqualTypeOf<{ value: typeof value } | { error: Response }>();
    if ('error' in result) throw new Error('Unexpected rejection');
    expect(result.value).toMatchObject({ provider: value.provider, model: value.model, extra: value.extra });
    expect(result.value.extra).toBe(value.extra);
    expect(value.stream).toBe(source);
    expect(result.value.stream).not.toBe(source);
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(pull).not.toHaveBeenCalled();

    const reader = result.value.stream.getReader();
    expect(await reader.read()).toEqual({ done: false, value: chunk });
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(pull).toHaveBeenCalledOnce();
    await reader.cancel();
    expect(source.locked).toBe(false);
    await expectReleasedOnce();
  });

  it('does not lose the last chunk when the source closes during a read', async () => {
    const source = controlledStream();
    const reader = (await guardedStream(source)).getReader();
    const pending = reader.read();
    const chunk = new Uint8Array([42]);
    source.controller.enqueue(chunk);
    source.controller.close();

    expect(await pending).toEqual({ done: false, value: chunk });
    expect(await reader.read()).toEqual({ done: true, value: undefined });
    expect(source.stream.locked).toBe(false);
    await expectReleasedOnce();
  });

  it.each(['close', 'error'] as const)('releases an idle stream on source %s without pulling', async terminal => {
    const source = controlledStream();
    const signal = new AbortController();
    const stream = await guardedStream(source, signal.signal);
    const error = new Error('upstream failed');
    if (terminal === 'close') source.controller.close();
    else source.controller.error(error);
    await Promise.resolve();
    await expectReleasedOnce(() => signal.abort('late abort'));
    expect(source.stream.locked).toBe(false);
    if (terminal === 'close') expect(await stream.getReader().read()).toEqual({ done: true, value: undefined });
    else await expect(stream.getReader().read()).rejects.toBe(error);
  });

  it('propagates a pending read error and releases exactly once', async () => {
    const source = controlledStream();
    const signal = new AbortController();
    const reader = (await guardedStream(source, signal.signal)).getReader();
    const error = new Error('upstream failed');
    const rejected = expect(reader.read()).rejects.toBe(error);
    source.controller.error(error);
    await rejected;
    expect(source.stream.locked).toBe(false);
    await expectReleasedOnce(() => signal.abort('late abort'));
  });

  it.each([false, true])('propagates cancellation and releases with a pending read: %s', async pendingRead => {
    const source = controlledStream();
    const signal = new AbortController();
    const stream = await guardedStream(source, signal.signal);
    const reader = pendingRead ? stream.getReader() : undefined;
    const pending = reader?.read();
    await (reader ? reader.cancel('consumer stopped') : stream.cancel('consumer stopped'));
    if (pending) expect(await pending).toEqual({ done: true, value: undefined });
    expect(source.cancel).toHaveBeenCalledExactlyOnceWith('consumer stopped');
    expect(source.stream.locked).toBe(false);
    await expectReleasedOnce(() => signal.abort('late abort'));
  });

  it('releases even when upstream cancellation rejects', async () => {
    const error = new Error('cancellation failed');
    const source = controlledStream(vi.fn().mockRejectedValue(error));
    const stream = await guardedStream(source);
    await expect(stream.cancel('stop')).rejects.toBe(error);
    expect(source.cancel).toHaveBeenCalledOnce();
    expect(source.stream.locked).toBe(false);
    await expectReleasedOnce();
  });

  it('releases without waiting for upstream cancellation to settle', async () => {
    let completeCancel!: () => void;
    const source = controlledStream(vi.fn(() => new Promise<void>(resolve => { completeCancel = resolve; })));
    const stream = await guardedStream(source);
    const cancellation = stream.cancel('stop');
    await expectReleasedOnce();
    completeCancel();
    await cancellation;
    expect(source.stream.locked).toBe(false);
  });

  it.each([false, true])('aborts and cancels an upstream stream with a pending read: %s', async pendingRead => {
    const source = controlledStream();
    const signal = new AbortController();
    const reader = (await guardedStream(source, signal.signal)).getReader();
    const rejected = pendingRead ? expect(reader.read()).rejects.toBe('request aborted') : undefined;
    signal.abort('request aborted');
    if (rejected) await rejected;
    else await expect(reader.read()).rejects.toBe('request aborted');
    expect(source.cancel).toHaveBeenCalledExactlyOnceWith('request aborted');
    expect(source.stream.locked).toBe(false);
    await expectReleasedOnce();
  });

  it('handles an already-aborted request and a rejecting upstream cancel', async () => {
    const signal = new AbortController();
    signal.abort('already aborted');
    const source = controlledStream(vi.fn().mockRejectedValue(new Error('cancel failed')));
    const stream = await guardedStream(source, signal.signal);
    await expect(stream.getReader().read()).rejects.toBe('already aborted');
    expect(source.cancel).toHaveBeenCalledExactlyOnceWith('already aborted');
    expect(source.stream.locked).toBe(false);
    await expectReleasedOnce();
  });

  it('releases on abort while task is pending and cancels its late stream without releasing twice', async () => {
    const signal = new AbortController();
    const source = controlledStream();
    let resolveTask!: (value: AiStreamResult) => void;
    const pending = guard.withAiRequestGuard(request(signal.signal), 'codex', () =>
      new Promise<AiStreamResult>(resolve => { resolveTask = resolve; }),
    );
    await expectBusy();
    signal.abort('request aborted');
    const replacement = await guardedStream();
    resolveTask({ stream: source.stream, provider: 'codex', model: 'test-model' });
    const result = await pending;
    if ('error' in result) throw new Error('Unexpected rejection');
    await expect(result.value.stream.getReader().read()).rejects.toBe('request aborted');
    expect(source.cancel).toHaveBeenCalledExactlyOnceWith('request aborted');
    await expectBusy();
    await replacement.cancel();
    await expectReleasedOnce();
  });

  it.each([null, undefined, false, 42, 'answer', { text: 'answer' }, { stream: 'not a stream' }])(
    'preserves non-stream value %j and releases immediately',
    async value => {
      const signal = new AbortController();
      const result = await guard.withAiRequestGuard(request(signal.signal), 'codex', async () => value);
      expect('value' in result && result.value).toBe(value);
      await expectReleasedOnce(() => signal.abort('late abort'));
    },
  );

  it('preserves nullable AI stream result types', async () => {
    const result = await guard.withAiRequestGuard(request(), 'codex', async (): Promise<AiStreamResult | null> => null);
    expectTypeOf(result).toEqualTypeOf<{ value: AiStreamResult | null } | { error: Response }>();
    expect(result).toEqual({ value: null });
    await expectReleasedOnce();
  });

  it.each([false, true])('releases a failing task after request abort: %s', async aborted => {
    const signal = new AbortController();
    const error = new Error('task failed');
    await expect(guard.withAiRequestGuard(request(signal.signal), 'codex', async () => {
      if (aborted) signal.abort('request aborted');
      throw error;
    })).rejects.toBe(error);
    await expectReleasedOnce(() => signal.abort('late abort'));
  });

  it('releases if an already-locked stream cannot be wrapped', async () => {
    const source = controlledStream();
    const reader = source.stream.getReader();
    await expect(guardedStream(source)).rejects.toBeInstanceOf(TypeError);
    reader.releaseLock();
    await expectReleasedOnce();
  });
});

describe('Codex access cookie validation', () => {
  it.each(['%', '%E0%A4%A', '%C0%AF'])('denies malformed access cookie %s without throwing a 500', async cookie => {
    const task = vi.fn(async () => null);
    const req = request(undefined, `xuanshu-ai-access=${cookie}`);
    expect(guard.hasCodexAccess(req)).toBe(false);
    const result = await guard.withAiRequestGuard(req, 'codex', task);
    expect('error' in result && result.error.status).toBe(403);
    expect('error' in result && result.error.headers.get('X-AI-Error')).toBe('codex-access-required');
    expect(task).not.toHaveBeenCalled();
  });

  it.each([
    `unrelated=%E0%A4%A; xuanshu-ai-access=${token}`,
    `xuanshu-ai-access=${token}; unrelated=%`,
  ])('ignores unrelated malformed cookies: %s', async cookie => {
    const req = request(undefined, cookie);
    expect(guard.hasCodexAccess(req)).toBe(true);
    await expect(guard.withAiRequestGuard(req, 'codex', async () => 'allowed')).resolves.toEqual({ value: 'allowed' });
  });

  it('exports token validation without consuming request or concurrency slots', async () => {
    const stream = await guardedStream();
    const req = request();
    for (let i = 0; i < 12; i += 1) expect(guard.hasCodexAccess(req)).toBe(true);
    await stream.cancel();
    await expect(guard.withAiRequestGuard(req, 'codex', async () => 'allowed')).resolves.toEqual({ value: 'allowed' });
  });

  it('requires a configured matching token and accepts percent-encoded values', () => {
    expect(guard.hasCodexAccess(request(undefined, ''))).toBe(false);
    expect(guard.hasCodexAccess(request(undefined, 'xuanshu-ai-access=wrong-token'))).toBe(false);
    vi.stubEnv('XUANSHU_AI_ACCESS_TOKEN', 'test token/+');
    expect(guard.hasCodexAccess(request(undefined, `xuanshu-ai-access=${encodeURIComponent('test token/+')}`))).toBe(true);
    vi.stubEnv('XUANSHU_AI_ACCESS_TOKEN', '');
    expect(guard.hasCodexAccess(request())).toBe(false);
  });
});
