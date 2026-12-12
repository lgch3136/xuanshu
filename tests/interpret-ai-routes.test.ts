import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { streamChat, hasAccess } = vi.hoisted(() => ({ streamChat: vi.fn(), hasAccess: vi.fn() }));

vi.mock('@/lib/ai/openai-compatible', () => ({
  streamOpenAICompatibleChat: streamChat,
  isAiProviderTimeoutError: (error: Error) => error.name === 'TimeoutError',
}));

// Isolate context wiring from access checks and provider runtime side effects.
vi.mock('@/lib/ai/request-guard', () => ({
  hasCodexAccess: hasAccess,
  readBoundedJson: async (req: Request) => ({ ok: true, value: await req.json() }),
  withAiRequestGuard: async (_req: Request, _provider: unknown, invoke: () => Promise<unknown>) => ({ value: await invoke() }),
}));

import { POST as postBaziInterpret } from '../app/api/bazi/interpret/route';
import { POST as postZiweiInterpret } from '../app/api/interpret/route';
import { POST as postHeming } from '../app/api/heming/route';
import { readAssistantText } from '../lib/ai/sse-client';
import { buildPalaceInsightDraft } from '../lib/ziwei/insight-prompts';
import { generateLiunianTransitLayer } from '../lib/ziwei/transit';

const BIRTH = { year: 1990, month: 5, day: 18, hour: 5, gender: 'male' as const };
const NOW = new Date('2026-09-21T16:30:00Z');

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  hasAccess.mockReset().mockReturnValue(false);
  streamChat.mockReset();
  streamChat.mockResolvedValue({
    provider: 'test-provider',
    model: 'test-model',
    reasoningEffort: 'high',
    stream: new ReadableStream({ start(controller) { controller.close(); } }),
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const SAMPLE = { ...BIRTH, month: 6, day: 15, hour: 6 };
function request(body: Record<string, unknown>) {
  return new Request('http://localhost/', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider: 'deepseek', ...body }),
  });
}

async function localText(response: Response) {
  expect(response.headers.get('X-AI-Provider')).toBe('local-fallback');
  let output = '';
  await readAssistantText(response.body!, text => { output = text; });
  expect(output).toContain('非 AI');
  return output;
}

describe('observation and question consistency', () => {
  it.each([
    ['紫微', postZiweiInterpret, { birthInfo: BIRTH }],
    ['八字', postBaziInterpret, { birthInfo: BIRTH }],
    ['合盘', postHeming, { birthInfoA: BIRTH, birthInfoB: SAMPLE }],
  ] as const)('%s never sends offline requests outside or substitutes local text for an explicit model', async (_name, post, birth) => {
    vi.stubEnv('AI_ALLOW_LOCAL_FALLBACK', '0');
    const disabled = await post(request({ ...birth, provider: 'local' }));
    expect(disabled.status).toBe(403);
    expect(disabled.headers.get('X-AI-Error')).toBe('local-not-enabled');
    vi.stubEnv('AI_ALLOW_LOCAL_FALLBACK', '1');
    const offline = await post(request({ ...birth, provider: 'local' }));
    expect(offline.status).toBe(200);
    expect(offline.headers.get('X-AI-Provider')).toBe('local');
    expect(offline.headers.get('X-AI-Degraded-Reason')).toBeNull();
    expect(await offline.text()).toContain('非 AI');
    expect(streamChat).not.toHaveBeenCalled();
    streamChat.mockRejectedValue(new Error('provider failure'));
    const explicit = await post(request({ ...birth, model: 'deepseek-flash' }));
    expect(explicit.status).toBe(503);
    expect(explicit.headers.get('X-AI-Error')).toBe('provider-error');
    expect(streamChat).toHaveBeenCalledTimes(1);
  });

  it('does not let a stale click override an explicitly requested palace', async () => {
    vi.stubEnv('AI_ALLOW_LOCAL_FALLBACK', '1');
    streamChat.mockResolvedValue(null);
    const response = await postZiweiInterpret(request({
      birthInfo: SAMPLE, readingContext: { view: 'mingpan', focusBranch: 4 },
      messages: [{ role: 'user', content: '这里先不看了，夫妻宫呢？' }],
    }));
    expect(JSON.parse(streamChat.mock.calls[0][0][1].content).readingContext).not.toHaveProperty('focusBranch');
    expect(await localText(response)).toContain('本命夫妻在戌位');
  });

  it.each([
    ['紫微', postZiweiInterpret, { birthInfo: BIRTH }],
    ['八字', postBaziInterpret, { birthInfo: BIRTH }],
    ['合盘', postHeming, { birthInfoA: BIRTH, birthInfoB: SAMPLE }],
  ] as const)('%s uses server access for provider alternates and keeps the response effort', async (_name, post, birth) => {
    for (const authorized of [false, true]) {
      hasAccess.mockReturnValue(authorized);
      const req = request({ ...birth, allowDeepSeekAlternates: !authorized });
      const response = await post(req);
      expect(response.status).toBe(200);
      expect(hasAccess).toHaveBeenLastCalledWith(req);
      expect(streamChat.mock.calls.at(-1)?.[1].allowDeepSeekAlternates).toBe(authorized);
      expect(response.headers.get('X-AI-Reasoning-Effort')).toBe('high');
    }
  });

  it.each([[28, 35, 26], [29, 36, 36]])('aligns the decade on January %i using the calculated age', async (day, age, startAge) => {
    const response = await postZiweiInterpret(request({
      birthInfo: SAMPLE, readingContext: {
        view: 'hecan', activeScope: 'liushi', selectedDaXianIndex: 3,
        liunianYear: 2025, targetMonth: 1, targetDay: day, targetHour: 10, targetMinute: 30,
      },
    }));
    expect(response.status).toBe(200);
    const { readingContext } = JSON.parse(streamChat.mock.calls[0][0][1].content);
    expect(readingContext.liunian.nominalAge).toBe(age);
    expect(readingContext.daxian.startAge).toBe(startAge);
    expect(Boolean(readingContext.alignmentNote)).toBe(day === 28);
  });

  it.each([
    { view: 'liuri', liunianYear: 2026, targetMonth: 2, targetDay: 29, targetHour: 8, targetMinute: 0 },
    { view: 'liushi', liunianYear: 2026, targetMonth: 2, targetDay: 2 },
    { view: 'liunian', liunianYear: '2026年' },
    { view: 'daxian', selectedDaXianIndex: 100 },
    { view: 'mingpan', focusBranch: 12 },
  ])('does not silently substitute a different scope: %o', async readingContext => {
    expect((await postZiweiInterpret(request({ birthInfo: SAMPLE, readingContext }))).status).toBe(400);
    expect(streamChat).not.toHaveBeenCalled();
  });

  it('keeps the same flow palace after narrowing scope, including in offline output', async () => {
    vi.stubEnv('AI_ALLOW_LOCAL_FALLBACK', '1');
    streamChat.mockResolvedValue(null);
    const draft = buildPalaceInsightDraft({
      name: '夫妻', branch: 4, stem: 0, stars: [], viewScope: 'hecan',
      originName: '官禄', liunianName: '夫妻', liushiName: '疾厄',
    });
    const response = await postZiweiInterpret(request({
      birthInfo: SAMPLE,
      readingContext: { view: 'hecan', activeScope: 'liunian', liunianYear: 2026, targetDay: 9, focusBranch: draft.focusBranch },
      messages: [{ role: 'user', content: draft.prompt }, { role: 'assistant', content: '旧稿' }],
    }));
    const { question, readingContext } = JSON.parse(streamChat.mock.calls[0][0][1].content);
    expect(question).toContain('夫妻');
    expect(question).not.toContain('疾厄');
    expect(readingContext).not.toHaveProperty('liushi');
    expect(readingContext).not.toHaveProperty('targetDay');
    const text = await localText(response);
    expect(text).toContain('夫妻在辰位，对应本命官禄');
    expect(text).toContain('紫微、天相');
    expect(text).not.toContain('夫妻坐戌');
  });

  it('honors the last real Bazi question and does not invent a different period when offline', async () => {
    vi.stubEnv('AI_ALLOW_LOCAL_FALLBACK', '1');
    streamChat.mockResolvedValue(null);
    const response = await postBaziInterpret(request({
      birthInfo: SAMPLE, targetYear: 2035,
      messages: [{ role: 'user', content: '今年呢？' }, { role: 'assistant', content: '事业财运' }],
    }));
    expect(JSON.parse(streamChat.mock.calls[0][0][1].content).question).toBe('今年呢？');
    expect(await localText(response)).toContain('请先把观察时间切到');
  });

  it('distinguishes a natal request from an unavailable transit even in the same view', async () => {
    vi.stubEnv('AI_ALLOW_LOCAL_FALLBACK', '1');
    streamChat.mockResolvedValue(null);
    const ask = async (content: string) => localText(await postZiweiInterpret(request({
      birthInfo: SAMPLE, readingContext: { view: 'liunian', liunianYear: 2026 },
      messages: [{ role: 'user', content }],
    })));
    const natal = await ask('只看本命夫妻宫');
    expect(natal).toContain('本命夫妻在戌位');
    expect(natal).toContain('破军');
    expect(natal).not.toContain('流年');
    expect(await ask('流年夫妻宫呢？')).toContain('夫妻在辰位，对应本命官禄');
    const unavailable = await ask('这个流时夫妻宫呢？');
    expect(unavailable).toContain('当前没有流时盘');
    expect(unavailable).not.toMatch(/紫微|破军/);
  });

  it.each([
    [postZiweiInterpret, '夫妻宫', '本命夫妻'],
    [postBaziInterpret, '藏干', '藏干是'],
  ] as const)('does not read the stated birth date as a requested transit date: %s, %s', async (post, term, expected) => {
    vi.stubEnv('AI_ALLOW_LOCAL_FALLBACK', '1');
    streamChat.mockResolvedValue(null);
    const response = await post(request({
      birthInfo: { ...SAMPLE, name: '事业样本' },
      messages: [{ role: 'user', content: `事业样本出生于1990年6月15日，请解释${term}` }],
    }));
    expect(JSON.parse(streamChat.mock.calls[0][0][1].content).question).not.toMatch(/事业样本|1990年/);
    const text = await localText(response);
    expect(text).toContain(expected);
    expect(text).not.toMatch(/观察时间切到|事业样本|1990年/);
  });

  it.each(['missing-api-config', 'provider-timeout', 'provider-error'])('marks the offline pair response: %s', async reason => {
    vi.stubEnv('AI_ALLOW_LOCAL_FALLBACK', '1');
    if (reason === 'missing-api-config') streamChat.mockResolvedValue(null);
    else streamChat.mockRejectedValue(Object.assign(new Error('合成服务错误'), {
      name: reason === 'provider-timeout' ? 'TimeoutError' : 'Error',
    }));
    const response = await postHeming(request({
      birthInfoA: BIRTH, birthInfoB: SAMPLE, question: '流年如何？',
    }));
    expect(response.headers.get('X-AI-Degraded-Reason')).toBe(reason);
    expect(await localText(response)).toContain('没有计算双方的岁运');
  });

  it('passes a single question, paired anonymized history and no prewritten answer to Heming', async () => {
    const question = '样本甲和样本乙该怎么讨论第二条？';
    const response = await postHeming(request({
      birthInfoA: { ...BIRTH, name: '样本甲' }, birthInfoB: { ...SAMPLE, name: '样本乙', unknownTime: true },
      question, provider: 'codex', model: 'sample-model', reasoningEffort: 'high',
      messages: [
        { role: 'user', content: '样本甲分工怎么谈？' },
        { role: 'assistant', content: '第二条是样本乙的预算。' },
        { role: 'user', content: question },
      ],
    }));
    expect(response.status).toBe(200);
    const [messages, options] = streamChat.mock.calls[0];
    expect(options).toMatchObject({ provider: 'codex', model: 'sample-model', reasoningEffort: 'high' });
    const payload = JSON.parse(messages[1].content);
    expect(payload.question).toBe('甲方和乙方该怎么讨论第二条？');
    expect(payload.history).toHaveLength(2);
    expect(payload.history[1].content).toContain('乙方的预算');
    expect(payload.chartB.birthInfo.unknownTime).toBe(true);
    expect(messages[1].content).not.toMatch(/样本甲|样本乙|本地合盘|合盘总览/);
  });
});

describe('interpret routes use the audited AI context', () => {
  it('rebuilds Ziwei transit facts instead of trusting client or historic claims', async () => {
    const response = await postZiweiInterpret(new Request('http://localhost/api/interpret', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        birthInfo: BIRTH,
        provider: 'deepseek',
        readingContext: {
          view: 'liunian', liunianYear: 2035,
          label: '伪造当前年份2020',
          liunian: { siHua: { 紫微: '伪造四化' } },
        },
        messages: [
          { role: 'assistant', content: '现在是2020年，紫微化忌。' },
          { role: 'user', content: '今年是哪年，所选流年呢？' },
        ],
      }),
    }));
    expect(response.status).toBe(200);
    expect(streamChat).toHaveBeenCalledOnce();
    const messages = streamChat.mock.calls[0][0];
    const payload = JSON.parse(messages[1].content);
    expect(payload.serverTime).toMatchObject({ year: 2026, month: 9, day: 22 });
    expect(payload.readingContext.liunian.targetYear).toBe(2035);
    expect(payload.readingContext.liunian.siHua).toEqual(generateLiunianTransitLayer(BIRTH, 2035).siHua);
    expect(JSON.stringify(payload.readingContext)).not.toContain('伪造');
    expect(payload.history).toEqual([{ role: 'assistant', content: '现在是2020年，紫微化忌。' }]);
    expect(payload.question).toBe('今年是哪年，所选流年呢？');
    expect(payload).not.toHaveProperty('localReading');
  });

  it('sends Bazi the selected moment and a single current question without a local draft', async () => {
    const question = '只解释当前月令，不用全文总览';
    const response = await postBaziInterpret(new Request('http://localhost/api/bazi/interpret', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        birthInfo: BIRTH,
        provider: 'deepseek',
        targetYear: 2035,
        targetMonth: 8,
        targetDay: 13,
        targetHour: 9,
        targetMinute: 30,
        chart: { dayMaster: { stem: '伪造日主' } },
        messages: [
          { role: 'user', content: '上一轮问题' },
          { role: 'assistant', content: '上一轮结论' },
          { role: 'user', content: question },
        ],
      }),
    }));
    expect(response.status).toBe(200);
    expect(streamChat).toHaveBeenCalledOnce();
    const payload = JSON.parse(streamChat.mock.calls[0][0][1].content);
    expect(payload.serverTime.year).toBe(2026);
    expect(payload.readingContext).toMatchObject({ year: 2035, month: 8, day: 13, hour: 9, minute: 30 });
    expect(payload.question).toBe(question);
    expect(payload.history).toHaveLength(2);
    expect(JSON.stringify(payload.history)).not.toContain(question);
    expect(payload.chart.dayMaster.stem).not.toBe('伪造日主');
    expect(payload.chart.structureEvidence.monthCommand).toBeTruthy();
    expect(payload).not.toHaveProperty('localReading');
  });
});
