import { describe, expect, it } from 'vitest';
import { generateBaziChart } from '../lib/bazi/algorithm';
import { buildConversationContext } from '../lib/shared/interpretation-context';
import { buildBaziInsightAiPrompt } from '../lib/bazi/prompts';
import {
  appendBaziTimingContext,
  getBaziNatalChatKey,
  getBaziTimingChatKey,
  getBaziTimingContextLabel,
  toBaziApiMessages,
  type BaziChatMessage,
} from '../lib/bazi/chat-context';

function makeChart(targetDay: number) {
  return generateBaziChart({
    year: 1987,
    month: 7,
    day: 10,
    hour: 8,
    clockHour: 15,
    clockMinute: 37,
    gender: 'male',
    province: '示例省',
    city: '模拟市',
    longitude: 126.75,
    targetYear: 2026,
    targetMonth: 8,
    targetDay,
    targetHour: 9,
    targetMinute: 30,
  });
}

describe('bazi chat context', () => {
  it('preserves the end of a long answer, skips interrupted text and leaves display history untouched', () => {
    const answer = '开头' + '𠀀'.repeat(900) + '最后一点有条件';
    const messages: BaziChatMessage[] = [
      { role: 'assistant', content: answer },
      { role: 'assistant', status: 'partial', content: '不要带入的残句' },
      { role: 'user', content: '最后一点呢？' },
    ];
    const uploaded = toBaziApiMessages(messages);
    expect(uploaded).toHaveLength(2);
    expect(uploaded[0].content).toMatch(/^开头[\s\S]*中段已省略[\s\S]*最后一点有条件$/);
    expect(uploaded[0].content.length).toBeLessThanOrEqual(1200);
    expect(new TextDecoder().decode(new TextEncoder().encode(uploaded[0].content))).toBe(uploaded[0].content);
    expect(messages[0].content).toBe(answer);
  });

  it('keeps same-time followups but never forwards claims from an older observation', () => {
    const turns = appendBaziTimingContext([
      { role: 'user', content: '今年工作呢？' }, { role: 'assistant', content: '旧盘的说法' },
    ], '切换观察时刻');
    turns.push({ role: 'user', content: '新盘呢？' }, { role: 'assistant', content: '新盘的说法' },
      { role: 'user', content: '请解释上一句' });
    const result = buildConversationContext(toBaziApiMessages(turns), '总览');
    expect(result.scopeChanged).toBe(true);
    expect(result.history.map(item => item.content)).toEqual(['新盘呢？', '新盘的说法']);
    expect(result.question).toBe('请解释上一句');
    expect(turns[1].content).toBe('旧盘的说法');
  });

  it('does not prefill the question with generated conclusions or an assumed fourth pillar', () => {
    const prompt = buildBaziInsightAiPrompt({ id: 'career', title: '事业财气', summary: '本地成稿不应进入模型' }, 2035);
    expect(prompt).toContain('2035年');
    expect(prompt).not.toMatch(/本地成稿|结合四柱|按以下结构/);
  });
  it('keeps the conversation identity when only the observation time changes', () => {
    const first = makeChart(13);
    const second = makeChart(14);

    expect(getBaziNatalChatKey(second)).toBe(getBaziNatalChatKey(first));
    expect(getBaziTimingChatKey(second)).not.toBe(getBaziTimingChatKey(first));
    expect(getBaziTimingContextLabel(second)).toContain('2026年8月14日 09:30');
  });

  it('preserves messages and marks the new observation context', () => {
    const messages: BaziChatMessage[] = [
      { role: 'user', content: '请看这个时刻。' },
      { role: 'assistant', content: '先按当前时刻分析。' },
    ];
    const context = '观察时刻已更新为 2026年8月14日 09:30。';
    const updated = appendBaziTimingContext(messages, context);

    expect(updated).toEqual([...messages, { role: 'context', content: context }]);
    expect(toBaziApiMessages(updated).at(-1)).toEqual({
      role: 'user',
      content: `[观察时刻变更] ${context}`,
    });
  });

  it('replaces a pending placeholder and coalesces repeated time changes', () => {
    const pending: BaziChatMessage[] = [
      { role: 'user', content: '请看这个时刻。' },
      { role: 'assistant', content: '' },
    ];
    const first = appendBaziTimingContext(pending, '切换到 13 日');
    const second = appendBaziTimingContext(first, '切换到 14 日');

    expect(second).toEqual([
      { role: 'user', content: '请看这个时刻。' },
      { role: 'context', content: '切换到 14 日' },
    ]);
  });

  it('does not create a context marker before the first question', () => {
    expect(appendBaziTimingContext([], '切换到 14 日')).toEqual([]);
  });

  it('bounds uploaded history without losing the latest question or changing visible history', () => {
    const history: BaziChatMessage[] = Array.from({ length: 20 }, (_, index) => ({
      role: index % 2 ? 'assistant' : 'user',
      content: '长回复'.repeat(5000),
    }));
    history.push({ role: 'context', content: '切换到 14 日' });
    history.push({ role: 'user', content: '现在的时刻呢？' });

    const uploaded = toBaziApiMessages(history);

    expect(uploaded).toHaveLength(6);
    expect(uploaded.every(message => message.content.length <= 1200)).toBe(true);
    expect(uploaded.at(-2)?.content).toBe('[观察时刻变更] 切换到 14 日');
    expect(uploaded.at(-1)?.content).toBe('现在的时刻呢？');
    expect(new TextEncoder().encode(JSON.stringify(uploaded)).byteLength).toBeLessThan(64_000);
    expect(history[0].content).toHaveLength(15_000);
    expect(history).toHaveLength(22);
  });
});
