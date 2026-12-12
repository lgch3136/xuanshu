import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { streamOpenAICompatibleChat, type AiStreamOptions } from '../lib/ai/openai-compatible';
import { readAssistantText } from '../lib/ai/sse-client';
import { withAiRequestGuard } from '../lib/ai/request-guard';
import { runCodexCliChat } from '../lib/ai/codex-cli';

vi.mock('../lib/ai/codex-cli', async importOriginal => ({
  ...await importOriginal<typeof import('../lib/ai/codex-cli')>(),
  runCodexCliChat: vi.fn(),
  resolveCodexCommand: () => 'synthetic-cli',
}));
vi.mock('../lib/ai/codex-models', async importOriginal => ({
  ...await importOriginal<typeof import('../lib/ai/codex-models')>(),
  getCodexModelCatalog: async () => ({
    models: [{ id: 'synthetic', isDefault: true, efforts: ['ultra'], defaultEffort: 'ultra' }],
  }),
}));

const fetchMock = vi.fn<typeof fetch>();
const encoder = new TextEncoder();
const messages = [{ role: 'user' as const, content: '合成问题' }];

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('DEEPSEEK_API_KEY', 'synthetic-only');
  vi.stubEnv('DEEPSEEK_MODEL', 'deepseek-flash');
  vi.stubEnv('DEEPSEEK_REASONING_EFFORT', 'max');
  vi.stubEnv('CODEX_CLI_TIMEOUT_MS', undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  fetchMock.mockReset();
  vi.mocked(runCodexCliChat).mockReset();
});

function upstream(status = 200) {
  let source!: ReadableStreamDefaultController<Uint8Array>;
  const cancel = vi.fn<() => Promise<void> | void>();
  const stream = new ReadableStream<Uint8Array>({ start(c) { source = c; }, cancel });
  fetchMock.mockResolvedValueOnce(new Response(stream, { status }));
  const send = (data: string) => source.enqueue(encoder.encode('data: ' + data + '\n\n'));
  return {
    cancel, stream, send,
    delta: (delta: object) => send(JSON.stringify({ choices: [{ delta }] })),
    comment: () => source.enqueue(encoder.encode(': keep-alive\n\n')),
    fail: () => source.error(new Error('offline')),
  };
}

async function open(options: AiStreamOptions = {}) {
  const result = await streamOpenAICompatibleChat(messages, { provider: 'deepseek', timeoutMs: 10, ...options });
  if (!result) throw new Error('Missing mocked stream');
  const signal = fetchMock.mock.calls.at(-1)![1]!.signal!;
  return { ...result, signal };
}

describe('compatible stream deadlines', () => {
  it('keeps the connection deadline separate from generation and cleans up a timed out handshake', async () => {
    fetchMock.mockImplementationOnce((_url, init) => new Promise<Response>((_resolve, reject) => {
      init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason), { once: true });
    }));
    const check = expect(open()).rejects.toMatchObject({ name: 'AiProviderTimeoutError', phase: 'headers' });
    await vi.advanceTimersByTimeAsync(10);
    await check;
    expect(vi.getTimerCount()).toBe(0);
  });

  it('lets default Max think for a long time without sending private reasoning or reusing the header timeout', async () => {
    const source = upstream();
    const { stream, signal, reasoningEffort } = await open();
    expect(reasoningEffort).toBe('max');
    const raw = new Response(stream).text();
    for (let n = 0; n < 8; n++) {
      await vi.advanceTimersByTimeAsync(150_000);
      source.delta({ reasoning_content: '不应出现在正文' });
    }
    await vi.advanceTimersByTimeAsync(1);
    source.delta({ content: '思考后的回答' });
    source.send('[DONE]');
    const wire = await raw;
    expect(wire).toContain(': thinking');
    expect(wire).not.toContain('不应出现在正文');
    expect(wire).toContain('思考后的回答');
    expect(wire).toContain('[DONE]');
    expect(source.cancel).toHaveBeenCalledOnce();
    expect(source.stream.locked).toBe(false);
    expect(signal.aborted).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('resets idle on text, not heartbeat traffic, keeping the partial answer on timeout', async () => {
    const source = upstream();
    source.cancel.mockImplementation(() => new Promise<void>(() => {}));
    const { stream, signal } = await open({ reasoningEffort: 'high' });
    const update = vi.fn();
    const check = expect(readAssistantText(stream, update)).rejects.toMatchObject({
      name: 'AiProviderTimeoutError', phase: 'idle',
    });
    await vi.advanceTimersByTimeAsync(100_000);
    source.delta({ content: '先保留这一句。' });
    await vi.advanceTimersByTimeAsync(90_000);
    source.comment();
    source.send('ping');
    source.delta({ role: 'assistant', content: null });
    await vi.advanceTimersByTimeAsync(29_999);
    expect(signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await check;
    expect(update).toHaveBeenLastCalledWith('先保留这一句。');
    expect(signal.aborted).toBe(true);
    expect(source.cancel).toHaveBeenCalledOnce();
    expect(source.stream.locked || stream.locked).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('caps an endlessly progressing Max stream, including private reasoning', async () => {
    const source = upstream();
    const { stream, signal } = await open();
    const check = expect(readAssistantText(stream, vi.fn())).rejects.toMatchObject({
      name: 'AiProviderTimeoutError', phase: 'total',
    });
    for (let n = 0; n < 29; n++) {
      await vi.advanceTimersByTimeAsync(60_000);
      source.delta(n % 2 === 0 ? { reasoning_content: '思考' } : { content: '正文' });
    }
    await vi.advanceTimersByTimeAsync(59_999);
    expect(signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await check;
    expect(signal.aborted).toBe(true);
    expect(source.cancel).toHaveBeenCalledOnce();
    expect(source.stream.locked).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('frees both real guard slots after silent responses, even with no downstream pull', async () => {
    const req = new Request('http://localhost/api/interpret', { headers: { origin: 'http://localhost', host: 'localhost' } });
    const launch = () => withAiRequestGuard(req, 'deepseek', () => open({ signal: req.signal }));
    const sources = [upstream(), upstream()];
    const first = await launch();
    const second = await launch();
    expect(first).toHaveProperty('value');
    expect(second).toHaveProperty('value');
    expect(await launch()).toMatchObject({ error: { status: 429 } });
    await vi.advanceTimersByTimeAsync(180_000);
    for (const item of sources) {
      expect(item.cancel).toHaveBeenCalledOnce();
      expect(item.stream.locked).toBe(false);
    }
    const next = await withAiRequestGuard(req, 'deepseek', () =>
      withAiRequestGuard(req, 'deepseek', async () => 'available'));
    expect(next).toEqual({ value: { value: 'available' } });
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(['parent', 'reader'])('cancels once on %s abort just before idle, without waiting for transport', async kind => {
    const parent = new AbortController();
    const source = upstream();
    source.cancel.mockImplementation(() => new Promise<void>(() => {}));
    const { stream, signal } = await open({ signal: parent.signal });
    await vi.advanceTimersByTimeAsync(179_999);
    if (kind === 'parent') {
      const check = expect(readAssistantText(stream, vi.fn())).rejects.toBe('context');
      parent.abort('context');
      await check;
    } else {
      await stream.cancel('user');
    }
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(1_800_000);
    expect(signal.reason).toBe(kind === 'parent' ? 'context' : 'user');
    expect(source.cancel).toHaveBeenCalledOnce();
    expect(source.stream.locked).toBe(false);
  });

  it.each(['done', 'error', 'malformed', 'length', 'offline'])('cleans up after %s', async kind => {
    const parent = new AbortController();
    const source = upstream();
    source.cancel.mockRejectedValue(new Error('cancel not acknowledged'));
    const { stream, signal } = await open({ signal: parent.signal });
    const result = readAssistantText(stream, vi.fn());
    if (kind === 'offline') source.fail();
    else {
      source.delta({ content: '正文' });
      if (kind === 'error') source.send('{"error":"upstream error"}');
      if (kind === 'malformed') source.send('{"choices":');
      if (kind === 'length') source.send('{"choices":[{"delta":{},"finish_reason":"length"}]}');
      source.send('[DONE]');
    }
    if (kind === 'done') await result;
    else await expect(result).rejects.toThrow();
    expect(vi.getTimerCount()).toBe(0);
    expect(source.stream.locked || stream.locked).toBe(false);
    parent.abort('late event');
    expect(signal.aborted).toBe(false);
  });

  it('does not wait on a hung error body before rejecting a non-OK response', async () => {
    const source = upstream(503);
    source.cancel.mockImplementation(() => new Promise<void>(() => {}));
    await expect(open()).rejects.toThrow('503');
    expect(vi.getTimerCount()).toBe(0);
    expect(source.cancel).toHaveBeenCalledOnce();
    expect(source.stream.locked).toBe(false);
  });

  it('leaves a long Codex CLI turn on its own timeout and delivers all Markdown and Unicode', async () => {
    const text = '一段合成回答。𠀀\n\n**核对盘面**\n'.repeat(300);
    vi.mocked(runCodexCliChat).mockImplementation(() => new Promise(resolve => {
      setTimeout(() => resolve(text), 540_000);
    }));
    const job = streamOpenAICompatibleChat(messages, { provider: 'codex', reasoningEffort: 'ultra' });
    await vi.advanceTimersByTimeAsync(540_000);
    const result = await job;
    expect(vi.mocked(runCodexCliChat).mock.calls[0][2]?.timeoutMs).toBe(600_000);
    expect(result).toMatchObject({ provider: 'codex-cli', model: 'synthetic', reasoningEffort: 'ultra' });
    let answer = '';
    await readAssistantText(result!.stream, value => { answer = value; });
    expect(answer).toBe(text);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
