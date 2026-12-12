export interface ChatHistoryMessage {
  role: 'user' | 'assistant';
  content: string;
  status?: 'complete' | 'streaming' | 'partial' | 'failed' | 'cancelled' | 'stopped';
}

export const AI_QUESTION_MAX_LENGTH = 1200;
const OMITTED = '\n[中段已省略]\n';

export function limitReadingText(value: string) {
  const text = value.trim();
  if (text.length <= AI_QUESTION_MAX_LENGTH) return text;
  // Keep the qualification or follow-up at the end, without splitting a surrogate pair.
  const split = Math.floor(AI_QUESTION_MAX_LENGTH * 2 / 3);
  const head = text.slice(0, split).replace(/[\uD800-\uDBFF]$/, '');
  const tail = text.slice(-(AI_QUESTION_MAX_LENGTH - split - OMITTED.length)).replace(/^[\uDC00-\uDFFF]/, '');
  return head + OMITTED + tail;
}

export function readChatMessages(input: unknown): ChatHistoryMessage[] {
  if (!Array.isArray(input)) return [];
  return input.flatMap((message): ChatHistoryMessage[] => {
    if (!message || typeof message.content !== 'string') return [];
    if (message.status !== undefined && message.status !== 'complete') return [];
    const role = message.role ?? 'user';
    if (role !== 'assistant' && role !== 'user') return [];
    const content = limitReadingText(message.content);
    return content ? [{ role, content }] : [];
  });
}

export function toAiApiMessages(messages: readonly ChatHistoryMessage[]): ChatHistoryMessage[] {
  return readChatMessages(messages).slice(-6);
}
