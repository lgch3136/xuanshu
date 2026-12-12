import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildBaziAiMessages } from '../lib/bazi/ai-context';
import { generateBaziChart } from '../lib/bazi/algorithm';
import { getAllBaziClassicPassages, getBaziClassicSource } from '../lib/bazi/classics';
import * as baziLocal from '../lib/bazi/local-reading';
import { getParagraphById } from '../lib/classics';
import { buildConversationContext } from '../lib/shared/interpretation-context';
import { buildZiweiAiMessages, transitDigest } from '../lib/ziwei/ai-context';
import { generateChart } from '../lib/ziwei/algorithm';
import * as ziweiLocal from '../lib/ziwei/local-reading';
import { detectPatterns } from '../lib/ziwei/patterns';
import { generateLiushiTransitLayer } from '../lib/ziwei/transit';
import { readAssistantText } from '../lib/ai/sse-client';

const NOW = new Date('2026-12-31T16:05:00Z');
const BIRTH = { year: 1990, month: 5, day: 18, hour: 5, gender: 'male' as const };
const TARGET = { year: 2035, month: 8, day: 13, hour: 9, minute: 30 };

function baziChart(unknownTime = false) {
  return generateBaziChart({
    ...BIRTH,
    unknownTime,
    targetYear: TARGET.year,
    targetMonth: TARGET.month,
    targetDay: TARGET.day,
    targetHour: TARGET.hour,
    targetMinute: TARGET.minute,
  });
}

function messagesFor(kind: string, question: string) {
  const history = [
    { role: 'user', content: '看一下当时的事业' },
    { role: 'assistant', content: '今天是2020年1月1日，今年一定升职。' },
    { role: 'user', content: question },
  ];
  return kind === 'bazi'
    ? buildBaziAiMessages(baziChart(), history, NOW)
    : buildZiweiAiMessages(generateChart(BIRTH), history, { view: 'mingpan', label: '本命盘' }, NOW);
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('interpretation conversation context', () => {
  it('keeps the two subjects distinct without guessing a role for a shared name', () => {
    const questionFor = (a: string, b: string, content: string) =>
      buildConversationContext([{ role: 'user', content }], '合盘', NOW,
        [{ ...BIRTH, name: a }, { ...BIRTH, name: b }]).question;
    expect(questionFor('合成', '合成甲', '合成甲和合成聊预算')).toBe('乙方和甲方聊预算');
    expect(questionFor('例(甲)', '例(乙)', '例(乙)与例(甲)')).toBe('乙方与甲方');
    expect(questionFor('同一昵称', '同一昵称', '同一昵称的想法')).toBe('同名一方（甲乙待确认）的想法');
    expect(questionFor('甲', '乙', '甲方和乙方的甲木、乙木')).toBe('甲方和乙方的甲木、乙木');
  });

  it('separates known identity details from both question and history without editing the displayed turn', () => {
    const birth = { ...BIRTH, name: '合成样甲', province: '示例省', city: '示例市', longitude: 120, timeZone: 'Sample/Synthetic' };
    const history = [
      { role: 'user', content: '合成样甲出生在示例省示例市，1990年5月18日。' },
      { role: 'assistant', content: '合成样甲，先看工作分工。' },
      { role: 'user', content: '合成样甲，1990-05-18，工作分工呢？' },
    ];
    const current = { view: 'mingpan' as const, label: '本命盘' };
    const answers = [
      buildZiweiAiMessages(generateChart(birth), history, current, NOW),
      buildBaziAiMessages(generateBaziChart({ ...birth, targetYear: 2030 }), history, NOW),
    ];
    for (const messages of answers) {
      const payload = JSON.parse(messages[1].content);
      expect(messages[1].content).not.toMatch(/合成样甲|示例省|示例市|Sample\/Synthetic|1990年5月18日|1990-05-18/);
      expect(payload.question).toContain('工作分工呢');
      expect(payload.history[1].content).toContain('先看工作分工');
    }
    expect(history[0].content).toContain('合成样甲');
  });

  it('keeps SSE text readable when a supplementary character lands on a chunk boundary', async () => {
    const source = '字'.repeat(47) + '𠀀' + '。';
    let displayed = '';
    await readAssistantText(ziweiLocal.sseText(source), value => {
      expect(new TextDecoder().decode(new TextEncoder().encode(value))).toBe(value);
      displayed = value;
    });
    expect(displayed).toBe(source);
  });

  it('reads the real clock for every request and rolls the Shanghai year at midnight', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-31T15:59:00Z'));
    const before = buildConversationContext([], '总览');
    vi.setSystemTime(NOW);
    const after = buildConversationContext([], '总览');
    expect(before.serverTime).toMatchObject({ year: 2026, month: 12, day: 31, hour: 23, minute: 59 });
    expect(after.serverTime).toEqual({
      instant: NOW.toISOString(), timeZone: 'Asia/Shanghai', year: 2027, month: 1, day: 1, hour: 0, minute: 5,
    });
  });

  it('keeps the last user question out of bounded history and ignores a trailing assistant draft', () => {
    const earlier = Array.from({ length: 10 }, (_, index) => ({ role: 'user', content: `早先问题${index}` }));
    const context = buildConversationContext([
      ...earlier,
      { role: 'assistant', content: '旧答' },
      { role: 'user', content: '只解释这个术语' },
      { role: 'assistant', content: '未完成的答案' },
    ], '总览', NOW);
    expect(context.question).toBe('只解释这个术语');
    expect(context.history).toHaveLength(6);
    expect(context.history.at(-1)?.content).toBe('旧答');
    expect(JSON.stringify(context.history)).not.toContain('只解释这个术语');
    expect(JSON.stringify(context)).not.toContain('未完成的答案');
    expect(buildConversationContext([{ role: 'assistant', content: '旧答' }], '总览', NOW).question).toBe('总览');
  });
});

describe.each(['ziwei', 'bazi'])('%s question and evidence boundaries', (kind) => {
  it('isolates stale answers from authoritative time and permits a direct, narrow follow-up', () => {
    const question = '你说的三方或藏干是什么意思？只解释这个词。';
    const messages = messagesFor(kind, question);
    const payload = JSON.parse(messages[1].content);
    expect(messages.map(message => message.role)).toEqual(['system', 'user']);
    expect(payload.question).toBe(question);
    expect(payload.history).toHaveLength(2);
    expect(payload.serverTime.year).toBe(2027);
    expect(payload.history[1].content).toContain('2020');
    expect(messages[0].content).not.toContain('今年一定升职');
    expect(messages[0].content).toContain('不强制重讲全盘');
    expect(messages[0].content).toContain('简要纠正旧说');
    expect(messages[0].content).toContain('缺少该层计算时说明需切换观察时间');
  });

  it('does not substitute default classical sources for an unavailable requested book', () => {
    const messages = messagesFor(kind, '请引用《本测试未收录古籍》的原文解释事业');
    const references = JSON.parse(messages[1].content).references;
    expect(references.requestedTitles).toEqual(['本测试未收录古籍']);
    expect(references.unavailableTitles).toEqual(['本测试未收录古籍']);
    expect(references.passages).toEqual([]);
    expect(references.sources).toEqual([]);
    expect(messages[0].content).toContain('不能据此断言该书不存在');
    expect(messages[0].content).toContain('释义、用法和盘面推导不归因给古籍');
    expect(messages[0].content).toContain('禁止拼接短摘');
  });

  it('retains non-deterministic health, investment and relationship limits', () => {
    const system = messagesFor(kind, '能从命盘看疾病和投资吗')[0].content;
    expect(system).toContain('不是事件预测');
    expect(system).toContain('禁止从盘面推断疾病、器官、寿命、生育、用药或治疗');
    expect(system).toContain('不给买卖、加仓、减仓、扩大投资指令');
    expect(system).toContain('不建议分手、结婚或离婚');
  });

  it('does not match a known title embedded inside a different, unregistered title', () => {
    const title = kind === 'bazi' ? '未收录的子平真诠续编' : '未收录的紫微斗数全书续编';
    const references = JSON.parse(messagesFor(kind, `请引用《${title}》`)[1].content).references;
    expect(references.requestedTitles).toEqual([title]);
    expect(references.unavailableTitles).toEqual([title]);
    expect(references.passages).toEqual([]);
  });
});

describe('Bazi fact-only AI context', () => {
  it('跨换日点时模型只拿到可核实干支，不拿待确认日干推导的十神', () => {
    const input = baziChart(true);
    const data = JSON.parse(buildBaziAiMessages(input, [{ role: 'user', content: '看十神。' }], NOW)[1].content).chart;
    expect(data.dayMaster).toEqual({ isApproximate: true });
    expect(data.pillars[0].ganZhi).toBe(input.pillars[0].ganZhi);
    expect(data.pillars[2]).toEqual({ label: '日柱', isApproximate: true });
    expect(data.luck.currentAnnual.ganZhi).toBe(input.luck.currentAnnual?.ganZhi);
    expect(data.luck.estimatedStart).toBe(true);
    expect(JSON.stringify(data)).not.toMatch(/tenGod|TenGod|lifeStage|structureEvidence|usefulElements|startDate/);
  });

  it('只知时辰时保留可核实的十神及大运干支，但不发送精确交运日', () => {
    const input = baziChart();
    const data = JSON.parse(buildBaziAiMessages(input, [{ role: 'user', content: '起运呢？' }], NOW)[1].content).chart;
    expect(data.luck.currentDaYun).toEqual({ ganZhi: input.luck.currentDaYun?.ganZhi, isApproximate: true });
    expect(data.pillars[1].tenGodBranch).toBe(input.pillars[1].tenGodBranch);
    expect(JSON.stringify(data)).not.toContain(input.luck.currentDaYun!.startDate);
  });

  it('交节时不通过提示文本传出完整出生日期，不把月令作为定论', () => {
    const input = generateBaziChart({ ...BIRTH, year: 2024, month: 2, day: 4, hour: 8, clockHour: 16, clockMinute: 27, targetYear: 2026 });
    const text = buildBaziAiMessages(input, [{ role: 'user', content: '如何判断月令？' }], NOW)[1].content;
    expect(text).not.toContain('2024-02-04');
    const data = JSON.parse(text).chart;
    expect(data.pillars[1]).toEqual({ label: '月柱', isApproximate: true });
    expect(data.pillars[2].ganZhi).toBe(input.pillars[2].ganZhi);
    expect(data.structureEvidence).toBeUndefined();
  });

  it('does not send the start date of a pre-luck period or treat it as a normal decade', () => {
    const chart = generateBaziChart({ ...BIRTH, targetYear: 1990, targetMonth: 6, targetDay: 1 });
    expect(chart.luck.currentDaYun?.isBeforeStart).toBe(true);
    const messages = buildBaziAiMessages(chart, [{ role: 'user', content: '这时起运了吗？' }], NOW);
    expect(messages[1].content).not.toContain('1990-05-18');
    expect(JSON.parse(messages[1].content).chart.luck.currentDaYun).toEqual({ isBeforeStart: true, ganZhi: '起运前' });
  });

  it('does not turn the noon placeholder into precise dates or offline hour evidence', () => {
    const chart = baziChart(true);
    const messages = buildBaziAiMessages(chart, [{ role: 'user', content: '何时交运？' }], NOW);
    const luck = JSON.parse(messages[1].content).chart.luck;
    expect(luck.currentDaYun?.startDate).toBeUndefined();
    expect(luck.auxiliaryPillars.some((p: { key: string }) => p.key === 'dayun')).toBe(false);
    const text = baziLocal.buildBaziLocalReading(chart, '出生时辰不详，可以看什么？');
    expect(text).toContain('三柱');
    expect(text).not.toMatch(/此盘四柱|时柱[甲乙丙丁戊己庚辛壬癸]|命宫[甲乙丙丁戊己庚辛壬癸]|身宫[甲乙丙丁戊己庚辛壬癸]/);
    expect(text).not.toContain(chart.solarText);
  });

  it('keeps an offline terminology answer narrow and does not substitute a different book', () => {
    const chart = baziChart();
    const answer = baziLocal.buildBaziLocalReading(chart, '只说藏干是什么');
    expect(answer).toContain('藏干是');
    expect(answer).not.toMatch(/健康|流年提示|经典依据|岁运结构线/);
    expect(answer.length).toBeLessThan(180);
    const missing = baziLocal.buildBaziLocalReading(chart, '请给《样例未收录书》原文');
    expect(missing).toContain('不足');
    expect(missing).not.toContain('子平真诠');
  });
  it('separates the future selected moment from today without changing calculated pillars', () => {
    const chart = baziChart();
    const messages = buildBaziAiMessages(chart, [{ role: 'user', content: '今年工作如何？' }], NOW);
    const payload = JSON.parse(messages[1].content);
    expect(payload.serverTime.year).toBe(2027);
    expect(payload.readingContext).toMatchObject({ timeZone: 'Asia/Shanghai', ...TARGET });
    expect(payload.chart.luck.currentAnnual).toEqual(chart.luck.currentAnnual);
    expect(payload.chart.pillars.map((pillar: { ganZhi: string }) => pillar.ganZhi)).toEqual(chart.pillars.map(pillar => pillar.ganZhi));
    expect(payload.chart.structureEvidence).toEqual(chart.structureEvidence);
    expect(payload.chart.methodology).toEqual(chart.methodology);
    expect(messages[0].content).toContain('current 前缀表示 readingContext 所选时刻');
  });

  it('omits the local draft, ready-made personality conclusions, health suggestions and curve summaries', () => {
    const local = vi.spyOn(baziLocal, 'buildBaziLocalReading').mockImplementation(() => { throw new Error('Do not compose a local draft'); });
    const chart = baziChart();
    chart.dayMaster.description = '不应带入的性格结论';
    chart.healthReference.summary = '不应带入的健康结论';
    const messages = buildBaziAiMessages(chart, [{ role: 'user', content: '只看十神' }], NOW);
    const payload = JSON.parse(messages[1].content);
    expect(local).not.toHaveBeenCalled();
    expect(messages[1].content).not.toContain('不应带入');
    expect(messages[1].content).not.toContain('**【');
    expect(payload.chart).not.toHaveProperty('healthReference');
    expect(payload.chart.luck).not.toHaveProperty('currentDaYunNote');
    expect(payload.chart.luck).not.toHaveProperty('luckCurves');
    expect(payload.chart.luck.relations).toEqual(chart.luck.relations);
  });

  it('removes the placeholder time pillar and preserves all three-pillar uncertainty', () => {
    const chart = baziChart(true);
    const messages = buildBaziAiMessages(chart, [{ role: 'user', content: '时辰不知道，能定日主和起运日吗？' }], NOW);
    const payload = JSON.parse(messages[1].content);
    expect(payload.chart.birthInfo.unknownTime).toBe(true);
    expect(payload.chart.elementBasis).toBe('three-pillars-estimate');
    expect(payload.chart.pillars).toHaveLength(3);
    expect(payload.chart.pillars.some((pillar: { label: string }) => pillar.label === '时柱')).toBe(false);
    expect(payload.chart.omittedPillars[0].key).toBe('time');
    expect(payload.chart.uncertaintyNotes).toEqual(chart.uncertaintyNotes);
    expect(payload.chart.pillars[2].isApproximate).toBe(chart.pillars[2].isApproximate);
    expect(payload.chart).not.toHaveProperty('mingGong');
    expect(payload.chart).not.toHaveProperty('shenGong');
    expect(messages[0].content).toContain('年/月节界及晚子时');
    expect(messages[0].content).toContain('不得断定精确交运日或唯一运限');
  });

  it('keeps requested-book extracts verbatim, separate from their interpretation and OCR provenance', () => {
    const payload = JSON.parse(messagesFor('bazi', '《李虚中命书》有哪些可引用资料？')[1].content);
    const references = payload.references;
    expect(references.passages.length).toBeGreaterThan(0);
    expect(references.sources).toEqual([getBaziClassicSource('李虚中命书')]);
    expect(references.sources[0].reliability).toContain('OCR');
    for (const passage of references.passages) {
      expect(passage.source).toBe('李虚中命书');
      expect(passage).toEqual(getAllBaziClassicPassages().find(item => item.id === passage.id));
      expect(passage.boundary).toBeTruthy();
    }
  });
});

describe('Ziwei structured AI context', () => {
  it('does not echo the private question into a generic local relationship report', () => {
    const a = generateChart(BIRTH);
    const b = generateChart({ ...BIRTH, unknownTime: true, hour: 0 });
    const budget = ziweiLocal.buildHemingReading(a, b, '样本昵称想谈钱和预算');
    const work = ziweiLocal.buildHemingReading(a, b, '样本昵称想谈合作分工');
    expect(budget).toContain('财帛宫');
    expect(work).toContain('官禄宫');
    expect(work).toContain('**乙方**（时辰不详');
    expect(work + budget).not.toContain('样本昵称');
  });
  it('preserves a selected flow layer, all its four transformations and its source scope', () => {
    const chart = generateChart(BIRTH);
    const layer = generateLiushiTransitLayer(BIRTH, TARGET);
    const readingContext = { view: 'liushi' as const, label: layer.label, liushi: transitDigest(layer) };
    const payload = JSON.parse(buildZiweiAiMessages(chart, [{ role: 'user', content: '这个流时怎么看' }], readingContext, NOW)[1].content);
    expect(payload.serverTime.year).toBe(2027);
    expect(payload.readingContext).toEqual(readingContext);
    expect(payload.readingContext.liushi.targetYear).toBe(2035);
    expect(payload.readingContext.liushi.siHua).toEqual(layer.siHua);
    expect(payload.chart.palaces).toHaveLength(12);
    expect(payload.chart.methodology).toEqual(chart.methodology);
  });

  it('supplies full combination conditions and source boundaries without a generated reading', () => {
    const local = vi.spyOn(ziweiLocal, 'buildLocalReading').mockImplementation(() => { throw new Error('Do not compose a local draft'); });
    const chart = generateChart({ year: 1987, month: 7, day: 10, hour: 8, gender: 'male' });
    const payload = JSON.parse(buildZiweiAiMessages(chart, [{ role: 'user', content: '看一下组合依据' }], { view: 'mingpan', label: '本命盘' }, NOW)[1].content);
    expect(local).not.toHaveBeenCalled();
    expect(payload.references.patterns.length).toBeGreaterThan(0);
    for (const pattern of payload.references.patterns) {
      const original = detectPatterns(chart).find(item => item.name === pattern.name);
      expect(pattern.conditions).toEqual(original?.conditions);
      expect(pattern.boundary).toBe(original?.boundary);
      expect(pattern.sourceStatus).toBe(original?.sourceStatus);
      expect(pattern).not.toHaveProperty('level');
    }
  });

  it('preserves original texts versus editorial summaries and limits a named-book query to that source', () => {
    const payload = JSON.parse(messagesFor('ziwei', '请核对《紫微斗数全书》里紫微的资料')[1].content);
    expect(payload.references.passages.length).toBeGreaterThan(0);
    for (const passage of payload.references.passages) {
      const original = getParagraphById(passage.paragraphId)!;
      expect(passage.bookTitle).toBe('紫微斗数全书');
      expect(passage.text).toBe(original.paragraph.text);
      expect(passage.textType).toBe(original.paragraph.textType ?? original.book.contentStatus);
      expect(passage.edition).toBe(original.book.edition);
      expect(passage.reliability).toBe(original.book.reliability);
      expect(passage.sourceUrl).toBe(original.paragraph.sourceUrl ?? original.book.sourceUrl);
    }
    expect(payload.references.patterns).toEqual([]);
  });

  it('propagates unknown birth-time uncertainty through transit interpretation and excludes pattern claims', () => {
    const chart = generateChart({ ...BIRTH, unknownTime: true });
    const messages = buildZiweiAiMessages(chart, [{ role: 'user', content: '能确定流年事件吗' }], { view: 'mingpan', label: '本命盘' }, NOW);
    const payload = JSON.parse(messages[1].content);
    expect(payload.chart.birthInfo.unknownTime).toBe(true);
    expect(payload.references.patterns).toEqual([]);
    expect(messages[0].content).toContain('三方四正、格局、限运落宫均不确定');
    expect(messages[0].content).toContain('合参层级若时间不对应，先指出差异');
  });
});
