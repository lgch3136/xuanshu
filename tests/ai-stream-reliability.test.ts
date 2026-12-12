import { afterEach, describe, expect, it, vi } from 'vitest';
import { streamOpenAICompatibleChat } from '../lib/ai/openai-compatible';
import { readAssistantText, readTextEventStream } from '../lib/ai/sse-client';

const encoder = new TextEncoder();

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function providerStream(source: UnderlyingSource<Uint8Array>) {
  vi.stubEnv('DEEPSEEK_API_KEY', 'test-key');
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(new ReadableStream(source))));
  const result = await streamOpenAICompatibleChat(
    [{ role: 'user', content: '请分析' }],
    { provider: 'deepseek' },
  );
  if (!result) throw new Error('Missing mocked stream');
  return result.stream;
}

describe('AI stream reliability', () => {
  it.each(['{"delta":', 'not JSON', '{"delta":{"text":9}}', '{}'])(
    'rejects a damaged UI frame before DONE and keeps only the intact prefix: %s', async broken => {
      const stream = new Response([
        'data: {"delta":{"text":"首句。"}}', 'data: ' + broken,
        'data: {"delta":{"text":"末句。"}}', 'data: [DONE]',
      ].join('\n\n')).body!;
      const update = vi.fn();
      await expect(readAssistantText(stream, update)).rejects.toThrow('未完成');
      expect(update).toHaveBeenLastCalledWith('首句。');
      expect(stream.locked).toBe(false);
    },
  );

  it.each(['{"choices":[', 'not JSON', '{"choices":[{"delta":{"content":7}}]}', '{"delta":{"text":false}}'])(
    'does not splice together a broken provider response: %s', async broken => {
      const cancel = vi.fn();
      const stream = await providerStream({
        start(controller) {
          controller.enqueue(encoder.encode([
            'data: {"choices":[{"delta":{"content":"首句。"}}]}', 'data: ' + broken,
            'data: {"choices":[{"delta":{"content":"末句。"}}]}', 'data: [DONE]', '',
          ].join('\n\n')));
        },
        cancel,
      });
      const update = vi.fn();
      await expect(readAssistantText(stream, update)).rejects.toThrow('未完成');
      expect(update).toHaveBeenLastCalledWith('首句。');
      expect(cancel).toHaveBeenCalledOnce();
    },
  );

  it('accepts comments, heartbeats, provider metadata, split UTF-8 and multi-line CRLF events', async () => {
    const stream = await providerStream({
      start(controller) {
        const data = [
          ': keep-alive', 'data: ping', 'data: {"choices":[{"delta":{"role":"assistant"}}]}',
          'data: {"choices":[\r\ndata: {"delta":{"content":"中文𠀀"}}]}',
          'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}',
          'data: {"choices":[],"usage":{"total_tokens":9}}', 'data: [DONE]',
        ].join('\r\n\r\n');
        for (const byte of encoder.encode(data)) controller.enqueue(Uint8Array.of(byte));
        controller.close();
      },
    });
    const update = vi.fn();
    await readAssistantText(stream, update);
    expect(update).toHaveBeenLastCalledWith('中文𠀀');
  });

  it('treats a truncated UTF-8 sequence in an otherwise valid message as damage', async () => {
    const body = new Uint8Array([
      ...encoder.encode('data: {"delta":{"text":"完整前段"}}\n\n'),
      ...encoder.encode('data: {"delta":{"text":"'), 0xe4, 0xb8, ...encoder.encode('"}}\n\ndata: [DONE]\n\n'),
    ]);
    const update = vi.fn();
    await expect(readAssistantText(new Response(body).body!, update)).rejects.toThrow('未完成');
    expect(update).toHaveBeenLastCalledWith('完整前段');
  });

  it('preserves supported upstream text envelopes and the client wire format', async () => {
    const stream = await providerStream({
      start(controller) {
        for (const frame of [
          { type: 'response.created' },
          { type: 'response.output_text.delta', delta: '甲' },
          { delta: { text: '乙' } },
          { output_text: '丙' },
          { choices: [{ message: { content: '丁' }, finish_reason: 'stop' }] },
        ]) controller.enqueue(encoder.encode('data: ' + JSON.stringify(frame) + '\n\n'));
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
      },
    });
    const output = await new Response(stream).text();
    expect(output).toBe(['甲', '乙', '丙', '丁'].map(text =>
      'data: ' + JSON.stringify({ delta: { text } }) + '\n\n').join('') + 'data: [DONE]\n\n');
  });

  it.each(['response.incomplete', 'response.failed', 'error', 42])(
    'keeps a terminal provider error out of the visible answer even with output_text (%s)', async type => {
      const stream = await providerStream({
        start(controller) {
          controller.enqueue(encoder.encode('data: {"delta":{"text":"已收"}}\n\n'));
          controller.enqueue(encoder.encode('data: ' + JSON.stringify({ type, output_text: '内部信息' }) + '\n\n'));
          controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        },
      });
      const wire = await new Response(stream).text();
      expect(wire).toBe('data: {"delta":{"text":"已收"}}\n\ndata: {"error":"incomplete"}\n\n');
    },
  );

  it('releases the client reader even if cancelling the transport never settles', async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(encoder.encode('data: [DONE]\n\n')); },
      cancel: () => new Promise<void>(() => {}),
    });
    await expect(readTextEventStream(stream, vi.fn())).resolves.toBe(true);
    expect(stream.locked).toBe(false);
  }, 1000);

  it('flushes a short buffered answer on failure and releases the reader', async () => {
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const stream = new ReadableStream<Uint8Array>({ start(value) { controller = value; } });
    const update = vi.fn();
    const result = readAssistantText(stream, update);
    const rejected = expect(result).rejects.toThrow('offline');
    controller.enqueue(encoder.encode('data: {"delta":{"text":"已收到的短句"}}\n\n'));
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(update).not.toHaveBeenCalled();
    controller.error(new Error('offline'));
    await rejected;

    expect(update).toHaveBeenLastCalledWith('已收到的短句');
    expect(stream.locked).toBe(false);
  });

  it('flushes buffered text synchronously on context abort and cancels a stalled stream', async () => {
    const controller = new AbortController();
    const cancel = vi.fn();
    const stream = new ReadableStream<Uint8Array>({
      start(source) { source.enqueue(encoder.encode('data: {"delta":{"text":"切换前的内容"}}\n\n')); },
      cancel,
    });
    const update = vi.fn();
    const result = readAssistantText(stream, update, controller.signal);
    const rejected = expect(result).rejects.toBe('context');
    await new Promise(resolve => setTimeout(resolve, 0));
    controller.abort('context');

    expect(update).toHaveBeenLastCalledWith('切换前的内容');
    await rejected;
    expect(cancel).toHaveBeenCalledOnce();
    expect(stream.locked).toBe(false);
  });

  it('cancels before reading an already-aborted request', async () => {
    const controller = new AbortController();
    controller.abort('user');
    const cancel = vi.fn();
    const stream = new ReadableStream<Uint8Array>({ cancel });
    const update = vi.fn();

    await expect(readAssistantText(stream, update, controller.signal)).rejects.toBe('user');
    expect(cancel).toHaveBeenCalledOnce();
    expect(update).not.toHaveBeenCalled();
    expect(stream.locked).toBe(false);
  });

  it('reports both an empty answer and an interrupted client connection as failures', async () => {
    await expect(readAssistantText(new Response('data: [DONE]\n\n').body!, vi.fn())).rejects.toThrow('可读内容');
    const update = vi.fn();
    await expect(readAssistantText(new Response('data: {"delta":{"text":"半句"}}\n\n').body!, update)).rejects.toThrow('连接中断');
    expect(update).toHaveBeenLastCalledWith('半句');
  });

  it('stops and unlocks a completed client stream without waiting for EOF', async () => {
    const cancel = vi.fn();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('data: {"delta":{"text":"完成"}}\n\ndata: [DONE]\n\n'));
      },
      cancel,
    });
    const update = vi.fn();
    await readAssistantText(stream, update);

    expect(update).toHaveBeenLastCalledWith('完成');
    expect(cancel).toHaveBeenCalledOnce();
    expect(stream.locked).toBe(false);
  });

  it('does not swallow failures thrown by the text consumer', async () => {
    const stream = new Response('data: {"delta":{"text":"完成。"}}\n\ndata: [DONE]\n\n').body!;
    await expect(readTextEventStream(stream, () => { throw new Error('consumer failed'); })).rejects.toThrow('consumer failed');
    expect(stream.locked).toBe(false);
  });

  it('does not turn a truncated upstream answer into a successful completion', async () => {
    const stream = await providerStream({
      start(controller) {
        controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"未完"}}]}\n\n'));
        controller.close();
      },
    });

    await expect(new Response(stream).text()).rejects.toThrow();
  });

  it('propagates upstream error events instead of silently accepting an empty answer', async () => {
    const stream = await providerStream({
      start(controller) {
        controller.enqueue(encoder.encode('data: {"error":{"message":"upstream failed"}}\n\n'));
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      },
    });

    await expect(new Response(stream).text()).rejects.toThrow();
  });

  it('cancels the upstream reader when the completion marker arrives before EOF', async () => {
    const cancel = vi.fn();
    const stream = await providerStream({
      start(controller) {
        controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"已完成"}}]}\n\n'));
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
      },
      cancel,
    });
    const received: string[] = [];
    await readTextEventStream(stream, text => received.push(text));

    expect(received).toEqual(['已完成']);
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('propagates downstream cancellation to an unfinished upstream stream', async () => {
    const cancel = vi.fn();
    const stream = await providerStream({ cancel });
    await stream.cancel();
    expect(cancel).toHaveBeenCalledOnce();
  });
});
