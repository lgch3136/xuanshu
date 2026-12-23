// @vitest-environment jsdom
import { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ReadingPanel from '@/components/ReadingPanel';
import BaziChatPanel from '@/components/BaziChatPanel';
import { generateBaziChart } from '@/lib/bazi/algorithm';
import { Fixture, mockTransport } from './fixtures/chat-panels';

let root: Root;
let service: ReturnType<typeof mockTransport>;
const textarea = () => document.querySelector('textarea')!;
const byLabel = <T extends HTMLElement>(label: string) => document.querySelector<T>('[aria-label="' + label + '"]')!;
const button = (text: string) => Array.from(document.querySelectorAll('button')).find(item => item.textContent === text)!;
const click = async (el: HTMLElement) => act(async () => { el.click(); });
const fill = async (text: string) => act(async () => {
  const input = textarea();
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(input, text);
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
const choose = async (label: string, value: string) => act(async () => {
  const select = byLabel<HTMLSelectElement>(label);
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
});
const respond = async (index: number, text: string, finish = true) => act(async () => {
  service.respond(index);
  service.text(index, text);
  if (finish) service.finish(index);
});

beforeEach(() => {
  document.body.replaceChildren(document.createElement('div'));
  root = createRoot(document.body.firstElementChild!);
  service = mockTransport();
  const prefs = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => prefs.get(key) ?? null,
    setItem: (key: string, value: string) => prefs.set(key, value),
  });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('fetch', service.fetch);
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

it('交节和换日处不把暂排月令、日主或十神作为确定事实', async () => {
  const input = { year: 2024, month: 2, day: 4, hour: 0, gender: 'male' as const, targetYear: 2026 };
  const exactMinute = generateBaziChart({ ...input, clockHour: 16, clockMinute: 27 });
  await act(async () => root.render(<BaziChatPanel chart={exactMinute} />));
  expect(document.body.textContent).toContain('月令待确认');
  expect(document.body.textContent).toContain('大运顺逆待确认');
  expect(document.body.textContent).not.toContain('月支本气为');
  const unknown = generateBaziChart({ ...input, day: 20, unknownTime: true });
  await act(async () => root.render(<BaziChatPanel chart={unknown} />));
  expect(document.body.textContent).toContain('日主待确认');
  expect(document.body.textContent).not.toContain('月支本气为');
  expect(service.requests).toHaveLength(0);
});

describe.each(['紫微', '八字'] as const)('%s解读面板', name => {
  const render = (day = 13, year = 1992) => act(async () => {
    root.render(<StrictMode><Fixture name={name} day={day} year={year} /></StrictMode>);
  });
  const ask = async (text: string) => {
    await fill(text);
    await click(byLabel('发送' + name + '问题'));
  };

  it('waits for explicit send and respects IME, model ranges, interruption, retry and partial responses', async () => {
    await render();
    expect(byLabel<HTMLSelectElement>('解读模型').value).toBe('deepseek:deepseek-flash');
    await choose('解读模型', 'codex:gpt-6-astra');
    await choose('思考强度', 'ultra');
    await choose('解读模型', 'codex:gpt-5.5');
    expect(byLabel('思考强度').textContent).not.toContain('Ultra');
    await choose('解读模型', 'codex:gpt-6-astra');
    await choose('思考强度', 'high');
    await click(button('事业'));
    await fill('停止测试');
    await act(async () => { textarea().dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Enter', isComposing: true })); });
    expect(service.requests).toHaveLength(0);
    await click(byLabel('发送' + name + '问题'));
    const [request] = service.requests;
    expect(request.body).toMatchObject({ model: 'gpt-6-astra', reasoningEffort: 'high', birthInfo: { year: 1992 } });
    expect(request.body).not.toHaveProperty('chart');
    expect(document.body.textContent).toContain('正在准备解读');
    await respond(0, '停止前短句', false);
    expect(document.body.textContent).not.toContain('停止前短句');
    await click(byLabel('停止本次' + name + '解读'));
    expect(request.signal?.aborted).toBe(true);
    expect(document.body.textContent).toContain('停止前短句');
    await click(button('重新解读'));
    expect(service.requests[1].body.messages).toEqual([{ role: 'user', content: '停止测试' }]);
    await act(async () => service.respond(1, 429));
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('上一条智能解读');
    expect(textarea().value).toBe('停止测试');
    expect(service.requests[1].cancelled).toBe(true);
    await click(button('重新解读'));
    await respond(2, '断线前短句', false);
    await act(async () => service.fail(2));
    expect(document.body.textContent).toContain('连接中断');
    expect(document.body.textContent).toContain('断线前短句');
  });

  it('keeps earlier turns visible, cancels stale streams and starts fresh for another person', async () => {
    await render();
    await ask('旧时刻提问');
    await respond(0, '旧时刻短句', false);
    await render(14);
    expect(service.requests[0].signal?.aborted).toBe(true);
    expect(document.body.textContent).toContain('旧时刻短句');
    await ask('等待旧响应头');
    await render(15);
    await ask('新时刻问题');
    await act(async () => service.respond(1));
    expect(service.requests[1].cancelled).toBe(true);
    await respond(2, '新时刻回答。');
    const body = service.requests[2].body;
    expect(body.targetDay ?? body.readingContext?.targetDay).toBe(15);
    expect(JSON.stringify(body.messages)).toContain('15日');
    expect(JSON.stringify(body.messages)).not.toContain('旧时刻');
    expect(document.body.textContent).toContain('新时刻回答。');
    await ask('切换命主');
    await render(15, 1993);
    await act(async () => service.respond(3));
    expect(service.requests[3].cancelled).toBe(true);
    expect(textarea().value).toBe('');
    expect(document.body.textContent).not.toContain('新时刻回答。');
  });

  it('keeps local turns private and limits long histories without truncating visible replies', async () => {
    await render();
    await choose('解读模型', 'local');
    await ask('只在本地核对');
    expect(service.requests[0].body.provider).toBe('local');
    await respond(0, '仅限本地。');
    await choose('解读模型', 'deepseek:deepseek-flash');
    for (let index = 1; index <= 4; index++) {
      await ask('长对话 ' + index);
      const body = service.requests[index].body;
      expect(JSON.stringify(body)).not.toContain('本地');
      expect(Buffer.byteLength(JSON.stringify(body))).toBeLessThan(64000);
      expect(body.messages.length).toBeLessThanOrEqual(6);
      expect(body.messages.every(message => message.content.length <= 1200)).toBe(true);
      await respond(index, '长回复'.repeat(9000) + '完整句尾');
    }
    expect(document.body.textContent).toContain('完整句尾');
    expect(document.body.textContent).toContain('仅限本地。');
  });

  it('keeps the Flash release of the original reply when switching to GPT', async () => {
    await render();
    expect(byLabel<HTMLSelectElement>('解读模型').selectedOptions[0].textContent).toBe('DeepSeek V4.1 Flash 1214');
    await ask('版本核对');
    expect(service.requests[0].body).toMatchObject({ provider: 'deepseek', model: 'deepseek-flash', reasoningEffort: 'max' });
    await respond(0, '第一条回答。');
    await choose('解读模型', 'codex:gpt-6-astra');
    expect(document.querySelector('.reading-meta')?.textContent).toContain('DeepSeek V4.1 Flash 1214');
  });
});

it('keeps an unsent question while completing both forms, then isolates a new partner', async () => {
  const render = (key: string, incomplete: boolean) => act(async () => {
    root.render(<ReadingPanel sessionKey={key} name="合盘" endpoint="/api/heming" scope="本命" scopeKey="pair"
      incompleteForm={incomplete} facts={null} topics={[{ label: '相处', prompt: '怎样沟通？' }]} payload={{}} />);
  });
  await render('empty', true);
  await fill('合作分工怎么谈？');
  await render('first', true);
  await render('both', false);
  expect(textarea().value).toBe('合作分工怎么谈？');
  await render('other', false);
  expect(textarea().value).toBe('');
});
