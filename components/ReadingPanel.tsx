'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUp, Check, ChevronDown, Copy, LoaderCircle, RotateCcw, Square, Trash2 } from 'lucide-react';
import { AI_QUESTION_MAX_LENGTH } from '@/lib/ai/chat-history';
import { getAiResponseErrorMessage } from '@/lib/ai/client-errors';
import { formatAiResponseSource } from '@/lib/ai/model-options';
import { readAssistantText } from '@/lib/ai/sse-client';
import { useAiModelSelection } from '@/lib/ai/use-model-selection';
import { buildReadingBody, changeScope, type ReadingQuestion, type ReadingTurn, type ThreadItem } from '@/lib/ai/reading-thread';
import { copyText } from '@/lib/shared/copy-text';
import AiModelPicker from './AiModelPicker';
import ReadingText from './ReadingText';

export interface ReadingTopic extends ReadingQuestion {
  label: string;
}

interface ReadingPanelProps {
  name: '紫微' | '八字' | '合盘';
  endpoint: '/api/interpret' | '/api/bazi/interpret' | '/api/heming';
  scope: string;
  scopeKey: string;
  /** A change of person resets the conversation, not the model selector. */
  sessionKey?: string;
  payload: Record<string, unknown>;
  topics: ReadingTopic[];
  focus?: ReadingTopic | null;
  facts: ReactNode;
  focusFacts?: ReactNode;
  incompleteForm?: boolean;
  warning?: string;
  blocked?: string;
  draft?: { id: number; text: string; autoSend: boolean };
  onBeforeSend?: () => boolean;
}

function ReadingAnswer({ turn }: { turn: ReadingTurn }) {
  const [copied, setCopied] = useState<'ok' | 'failed'>();
  const busy = turn.status === 'waiting' || turn.status === 'receiving';
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(undefined), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <article className="reading-turn">
      <div className="reading-question">{turn.question.preview ?? turn.question.prompt}</div>
      <div className="reading-meta">
        <span>{turn.scope}{turn.source && ' · ' + turn.source}</span>
        {!busy && turn.answer && (
          <button type="button" className="reading-icon" title="复制本段解读" aria-label="复制本段解读"
            onClick={async () => setCopied(await copyText(turn.answer) ? 'ok' : 'failed')}>
            {copied === 'ok' ? <Check size={16} /> : <Copy size={15} />}
          </button>
        )}
      </div>
      {copied && <p className="reading-copy-note" role="status">{copied === 'ok' ? '已复制' : '浏览器不允许复制，请选中文字复制。'}</p>}
      {turn.answer && <ReadingText text={turn.source === '本地核对（非 AI）'
        ? turn.answer.replace(/^\*\*本地盘面核对（非 AI）\*\*\s*/, '') : turn.answer} />}
      {(turn.status === 'failed' || turn.status === 'stopped') && <small>
        {turn.status === 'stopped' ? '已停止' : '未完成'}{turn.answer && ' · 仅保留已收到的部分'}
      </small>}
    </article>
  );
}

function Progress({ started, receiving, connected }: { started: number; receiving: boolean; connected: boolean }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [started]);
  return (
    <div className="reading-progress">
      <LoaderCircle className="animate-spin" size={16} aria-hidden="true" />
      <span role="status">{receiving ? '正在分段写入' : connected ? '已连接，正在整理依据' : '正在准备解读'}</span>
      {seconds > 0 && <small aria-hidden="true">{seconds} 秒</small>}
    </div>
  );
}

export default function ReadingPanel(props: ReadingPanelProps) {
  const ai = useAiModelSelection();
  const pendingInput = useRef('');
  return <Conversation key={props.sessionKey} ai={ai} pendingInput={pendingInput} {...props} />;
}

function Conversation({
  ai, pendingInput, incompleteForm, focusFacts,
  name, endpoint, scope, scopeKey, payload, topics, focus, facts, warning, blocked, draft, onBeforeSend,
}: ReadingPanelProps & { ai: ReturnType<typeof useAiModelSelection>; pendingInput: { current: string } }) {
  const [input, setInput] = useState(() => pendingInput.current);
  const [thread, setThread] = useState<ThreadItem[]>([]);
  const [topicIndex, setTopicIndex] = useState(0);
  const [useFocus, setUseFocus] = useState(true);
  const [error, setError] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [showTopics, setShowTopics] = useState(false);
  const [started, setStarted] = useState(0);
  const previousScope = useRef(scopeKey);
  const request = useRef<AbortController | null>(null);
  const lastDraft = useRef(0);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const [newTurn, setNewTurn] = useState(0);
  const last = thread.at(-1);
  const turn = last && 'question' in last ? last : null;
  const busy = started !== 0;
  const canSubmit = !blocked && ai.canSubmit;
  const active = (useFocus && focus) || topics[topicIndex] || topics[0];
  const hasThread = thread.length > 0;
  const showDraft = !busy && (!hasThread || showTopics);

  // Preserve an unsent question while completing two forms, not after replacing a partner.
  useEffect(() => {
    pendingInput.current = incompleteForm ? input : '';
  }, [incompleteForm, input, pendingInput]);

  useEffect(() => () => {
    const controller = request.current;
    request.current = null;
    controller?.abort('unmount');
  }, []);

  useEffect(() => {
    if (previousScope.current === scopeKey) return;
    previousScope.current = scopeKey;
    // Abort first: the SSE reader flushes any incomplete paragraph synchronously.
    request.current?.abort('context');
    request.current = null;
    setThread(prior => changeScope(prior, scope));
    setStarted(0);
    setError('');
    setConfirmClear(false);
    setShowTopics(false);
    setUseFocus(true);
    setNewTurn(value => value + 1);
  }, [scope, scopeKey]);

  useEffect(() => {
    setUseFocus(true);
    if (focus) setShowTopics(true);
  }, [focus?.prompt]);

  useEffect(() => {
    const container = log.current;
    const row = container?.lastElementChild;
    if (container && row instanceof HTMLElement) {
      container.scrollTop += row.getBoundingClientRect().top - container.getBoundingClientRect().top - 10;
    }
  }, [newTurn]);

  async function send(question: ReadingQuestion, retry = false) {
    const prompt = question.prompt.trim();
    if (!prompt || request.current || !canSubmit || onBeforeSend?.() === false) return;
    const controller = new AbortController();
    request.current = controller;
    const history = retry ? thread.slice(0, -1) : thread;
    const item: ReadingTurn = { question: { ...question, prompt }, scope, answer: '', status: 'waiting', localOnly: ai.localOnly };
    const update = (changes: Partial<ReadingTurn>) => {
      if (request.current !== controller) return;
      Object.assign(item, changes);
      setThread([...history, { ...item }]);
    };
    setConfirmClear(false);
    setShowTopics(false);
    setError('');
    setStarted(Date.now());
    if (input.trim() === prompt) setInput('');
    update({});
    setNewTurn(value => value + 1);
    try {
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
        body: JSON.stringify({ ...buildReadingBody(payload, item.question, ai.localOnly ? [] : history), ...ai.request }),
      });
      if (controller.signal.aborted || request.current !== controller || !response.ok) {
        await response.body?.cancel().catch(() => undefined);
        if (request.current !== controller) return;
        throw new Error(getAiResponseErrorMessage(response, '这次解读没有完成，请核对资料或稍后重试。'));
      }
      if (!response.body) throw new Error('没有收到解读内容，请重试。');
      update({ localOnly: ai.localOnly || response.headers.get('X-AI-Provider') === 'local-fallback',
        source: formatAiResponseSource(response.headers.get('X-AI-Provider'),
          response.headers.get('X-AI-Model'), response.headers.get('X-AI-Reasoning-Effort'),
          response.headers.get('X-AI-Model-Label')) });
      await readAssistantText(response.body, answer => update({ answer, status: 'receiving' }), controller.signal);
      controller.signal.throwIfAborted();
      update({ status: 'complete' });
    } catch (cause) {
      if (request.current !== controller) return;
      const stopped = controller.signal.aborted;
      update({ status: stopped ? 'stopped' : 'failed' });
      setError(stopped ? '已停止本次解读。' : item.answer ? '连接中断，回答还没写完。'
        : cause instanceof TypeError ? '暂时连不上解读服务，请检查网络后重试。'
        : cause instanceof Error ? cause.message : '解读未完成，请稍后重试。');
      if (!question.label && !item.answer) setInput(current => current || prompt);
    } finally {
      if (request.current === controller) {
        request.current = null;
        setStarted(0);
      }
    }
  }

  useEffect(() => {
    if (!draft?.id || !draft.text || draft.id === lastDraft.current || ai.loading) return;
    lastDraft.current = draft.id;
    if (draft.autoSend && !request.current && canSubmit) void send({ prompt: draft.text });
    else {
      setInput(draft.text);
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [draft?.id, ai.loading]);

  const clear = () => {
    setThread([]);
    setError('');
    setConfirmClear(false);
    setShowTopics(false);
    setInput('');
  };
  const submit = () => send({
    prompt: input,
    focusBranch: useFocus && /这[一颗个张]?(格|宫|星|位置)|此宫|这里|所选/.test(input) ? focus?.focusBranch : undefined,
  });

  return (
    <section className="reading-panel" id={name === '八字' ? 'bazi-ai' : undefined} aria-label={name + '解读'}>
      <div className="reading-header">
        <div className="reading-heading">
          <h2>{name}解读</h2>
          <span title={scope}>{scope}</span>
          {hasThread && !busy && <button className="reading-icon" type="button" title="清空对话" aria-label="清空对话"
            onClick={() => setConfirmClear(!confirmClear)}><Trash2 size={16} /></button>}
        </div>
        <AiModelPicker controller={ai} disabled={busy} />
        {confirmClear && <div className="reading-confirm" role="group" aria-label="清空对话">
          清空这张盘的对话？
          <button type="button" onClick={() => setConfirmClear(false)}>取消</button>
          <button type="button" onClick={clear}>清空</button>
        </div>}
        {blocked && <p role="status" className="reading-warning">{blocked}</p>}
        {warning && <p className="reading-warning">{warning}</p>}
      </div>
      <div className="reading-log" ref={log} aria-label="本次对话" tabIndex={0}>
        {!hasThread && <div className="reading-opening">
          {useFocus && focus && focusFacts ? focusFacts : facts}
          {showDraft && !input.trim() && <p className="reading-preview">{active.preview ?? active.prompt}</p>}
        </div>}
        {thread.map((item, index) => 'change' in item
          ? <p key={index} className="reading-change" role="status">已更新为 {item.change}，后续按新盘面解读。</p>
          : <ReadingAnswer key={index} turn={item} />)}
      </div>
      {busy && <Progress started={started} receiving={!!turn?.answer} connected={!!turn?.source} />}
      {error && <div className="reading-error" role="alert">
        <span>{error}</span>
        {turn && (!turn.localOnly || ai.localOnly) && <button type="button" disabled={!canSubmit} onClick={() => send(turn.question, true)}>
          <RotateCcw size={14} />重新解读
        </button>}
      </div>}
      <div className="reading-footer">
        {(hasThread || Boolean(input.trim())) && !busy && <button className="reading-topics-toggle" type="button" aria-expanded={showTopics}
          onClick={() => setShowTopics(!showTopics)}>
          {focus && useFocus ? focus.label : '选个主题'}<ChevronDown size={14} />
        </button>}
        {showDraft && (!input.trim() || showTopics) && <>
          <div className="reading-topics" role="group" aria-label="解读主题">
            {topics.map((topic, index) => <button key={topic.label} type="button"
              aria-pressed={active === topic} onClick={() => { setUseFocus(false); setTopicIndex(index); }}>
              {topic.label}
            </button>)}
          </div>
          {focus && !useFocus && <button type="button" className="reading-refocus" onClick={() => setUseFocus(true)}>
            查看所选：{focus.label}
          </button>}
          <button type="button" className="reading-start" disabled={!canSubmit}
            onClick={() => send(active)}>
            {ai.localOnly ? '核对' : '解读'}{active.label}
          </button>
        </>}
        <form className="reading-compose" onSubmit={event => { event.preventDefault(); if (!busy) void submit(); }}>
          <textarea aria-label={name + '追问'} ref={inputRef} rows={1} maxLength={AI_QUESTION_MAX_LENGTH}
            value={input} onChange={event => setInput(event.target.value)}
            placeholder={hasThread ? '继续问一个具体问题…' : '或写下自己的问题…'}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) {
                event.preventDefault();
                if (!busy) void submit();
              }
            }} />
          {busy
            ? <button type="button" key="stop" className="reading-send" aria-label={'停止本次' + name + '解读'} title="停止本次解读"
                onClick={() => request.current?.abort('user')}><Square size={15} fill="currentColor" /></button>
            : <button type="submit" key="send" className="reading-send" title="发送问题"
                disabled={!canSubmit || !input.trim()} aria-label={'发送' + name + '问题'}><ArrowUp size={20} /></button>}
        </form>
        {input.length > AI_QUESTION_MAX_LENGTH - 100
          ? <small role="status">{input.length} / {AI_QUESTION_MAX_LENGTH} 字</small>
          : (!hasThread || ai.localOnly || turn?.localOnly) && <small>{ai.localOnly ? '仅核对盘面，不调用外部模型'
            : turn?.localOnly ? '新问题将由模型解读，不附带本地核对记录' : '发送盘面摘要及提问，请勿填写隐私信息'}</small>}
      </div>
    </section>
  );
}
