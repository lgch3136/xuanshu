import { toAiApiMessages } from './chat-history';

export interface ReadingQuestion {
  prompt: string;
  label?: string;
  preview?: string;
  focusBranch?: number;
}

export interface ReadingTurn {
  question: ReadingQuestion;
  answer: string;
  source?: string;
  localOnly?: boolean;
  scope: string;
  status: 'waiting' | 'receiving' | 'complete' | 'stopped' | 'failed';
}

export interface ReadingChange {
  change: string;
}

export type ThreadItem = ReadingTurn | ReadingChange;

// A time change preserves the transcript, but starts a new evidence window.
export function changeScope(thread: ThreadItem[], scope: string): ThreadItem[] {
  if (!thread.length) return thread;
  const prior = thread.slice();
  const last = prior.at(-1)!;
  if ('change' in last) prior.pop();
  else if (last.status === 'waiting' || last.status === 'receiving') {
    prior[prior.length - 1] = { ...last, status: 'stopped' };
  }
  return [...prior, { change: scope }];
}

export function readingMessages(thread: ThreadItem[], question: ReadingQuestion) {
  const start = thread.findLastIndex(item => 'change' in item || item.localOnly);
  const scopeChanged = start >= 0 && 'change' in thread[start];
  const messages: { role: 'user' | 'assistant'; content: string }[] = [];
  for (const item of thread.slice(Math.max(0, start))) {
    if ('change' in item) {
      messages.push({ role: 'user', content: '[解读范围变更] ' + item.change });
    } else if (!item.localOnly && item.status === 'complete' && item.answer.trim()) {
      messages.push({ role: 'user', content: item.question.prompt }, { role: 'assistant', content: item.answer });
    }
  }
  // Keep complete pairs rather than the tail of an orphaned answer.
  if (messages.length > 5) messages.splice(scopeChanged ? 1 : 0, messages.length - (scopeChanged ? 5 : 4));
  return toAiApiMessages([...messages, { role: 'user', content: question.prompt }]);
}

export function buildReadingBody(
  data: Record<string, unknown>, question: ReadingQuestion, thread: ThreadItem[],
) {
  const body = { ...data, messages: readingMessages(thread, question) };
  if (question.focusBranch === undefined) return body;
  return {
    ...body,
    readingContext: { ...((data.readingContext as object | undefined) ?? { view: 'mingpan' }), focusBranch: question.focusBranch },
  };
}
