export function shouldFlushAssistantText(nextText: string, shownText: string, force = false) {
  if (force) return nextText !== shownText;
  const pending = nextText.slice(shownText.length);
  if (!pending || /[\uD800-\uDBFF]$/.test(pending)) return false;
  return /\n\s*\n/.test(pending) || pending.length >= 180
    || (pending.length >= 42 && /[。！？；]\s*$/.test(pending));
}

export class IncompleteSseEventError extends Error {
  constructor() {
    super('本次回答未完成，请重试或缩小问题范围。');
    this.name = 'IncompleteSseEventError';
  }
}

// Both sides of the proxy use the same framing. A damaged data frame must not
// disappear between two valid deltas and a later [DONE].
export async function readSseMessages(
  stream: ReadableStream<Uint8Array>,
  onMessage: (message: Record<string, unknown>) => void,
  signal?: AbortSignal,
) {
  const reader = stream.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const dataLines: string[] = [];
  let line = '';

  const dispatch = () => {
    const data = dataLines.join('\n').trim();
    dataLines.length = 0;
    if (!data || /^(?:ping|pong|keep-?alive|heartbeat|\[ping\])$/i.test(data)) return false;
    if (data === '[DONE]') return true;
    let message;
    try {
      message = JSON.parse(data);
    } catch {
      throw new IncompleteSseEventError();
    }
    if (!message || typeof message !== 'object' || Array.isArray(message)) throw new IncompleteSseEventError();
    if (message.type !== 'ping' && message.type !== 'heartbeat') onMessage(message);
    return false;
  };

  const consumeLine = () => {
    const field = line.replace(/\r$/, '');
    line = '';
    if (!field) return dispatch();
    if (!field.trim()) return false;
    if (field.startsWith('data:')) dataLines.push(field.slice(5).replace(/^ /, ''));
    else if (field !== 'data' && !/^(?::|event:|id:|retry:)/.test(field)) throw new IncompleteSseEventError();
    return false;
  };
  const decode = (bytes?: Uint8Array, more = false) => {
    try {
      return decoder.decode(bytes, { stream: more });
    } catch {
      throw new IncompleteSseEventError();
    }
  };

  let cancelled = false;
  const cancel = () => {
    if (cancelled) return;
    cancelled = true;
    // cancel() settles pending reads immediately; the underlying transport may
    // take arbitrarily long to acknowledge cancellation or even reject it.
    void reader.cancel(signal?.reason).catch(() => undefined);
  };
  signal?.addEventListener('abort', cancel, { once: true });
  try {
    signal?.throwIfAborted();
    while (true) {
      const { done, value } = await reader.read();
      signal?.throwIfAborted();
      if (done) break;
      // Decode one line at a time so a bad byte cannot erase earlier frames in this chunk.
      let offset = 0;
      while (offset < value.length) {
        signal?.throwIfAborted();
        const end = value.indexOf(10, offset);
        if (end < 0) {
          line += decode(value.subarray(offset), true);
          break;
        }
        line += decode(value.subarray(offset, end));
        if (consumeLine()) return true;
        offset = end + 1;
      }
    }
    line += decode();
    if (line && consumeLine()) return true;
    return dispatch();
  } finally {
    signal?.removeEventListener('abort', cancel);
    cancel();
    reader.releaseLock();
  }
}

export function readTextEventStream(
  stream: ReadableStream<Uint8Array>,
  onText: (text: string) => void,
  signal?: AbortSignal,
) {
  return readSseMessages(stream, message => {
    const delta = message.delta as { text?: unknown } | undefined;
    if (message.error || typeof delta?.text !== 'string') throw new IncompleteSseEventError();
    if (delta.text) onText(delta.text);
  }, signal);
}

export async function readAssistantText(
  stream: ReadableStream<Uint8Array>,
  onText: (text: string) => void,
  signal?: AbortSignal,
) {
  let text = '';
  let displayed = '';
  const flush = (force = false) => {
    if (!shouldFlushAssistantText(text, displayed, force)) return;
    displayed = text;
    onText(text);
  };
  // Preserve buffered text synchronously before a context change clears the request.
  const onAbort = () => flush(true);
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    const completed = await readTextEventStream(stream, delta => {
      text += delta;
      flush();
    }, signal);
    if (!completed) throw new Error('连接中断，解读尚未完成，请重新提问。');
    if (!text.trim()) throw new Error('本次没有整理出可读内容，可以换一个问题再试。');
  } finally {
    signal?.removeEventListener('abort', onAbort);
    flush(true);
  }
}
