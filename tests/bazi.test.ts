import { describe, expect, it, vi } from 'vitest';
import { POST as postBaziInterpret } from '../app/api/bazi/interpret/route';
import { generateBaziChart } from '../lib/bazi/algorithm';
import {
  getAllBaziClassicEntries,
  getAllBaziClassicPassages,
  getAllBaziClassicSources,
  getBaziClassicSource,
  searchBaziClassicLibrary,
  searchBaziClassicPassages,
} from '../lib/bazi/classics';
import { buildBaziHistoryLabel, isSameBaziForm, isSameBaziHistoryEntry } from '../lib/bazi/history';
import { buildBaziLocalReading, compactBaziChart } from '../lib/bazi/local-reading';
import { buildBaziInsightAiPrompt, getBaziInsightClassicQuery } from '../lib/bazi/prompts';
import { parseBaziBirthInfo, parseBaziInterpretRequest, sanitizeBaziMessages } from '../lib/bazi/request';
import { buildBaziReviewNote } from '../lib/bazi/review-note';
import type { BaziHistoryEntry } from '../lib/bazi/history';

const AI_ENV_KEYS = ['AI_PROVIDER', 'AI_PROVIDER_TIMEOUT_MS', 'DEEPSEEK_API_KEY', 'OPENAI_API_KEY', 'KIMI_API_KEY'] as const;

function readSseText(body: string) {
  return body.split('\n')
    .filter(line => line.startsWith('data: '))
    .map(line => line.slice(6).trim())
    .filter(data => data && data !== '[DONE]')
    .map(data => JSON.parse(data).delta?.text ?? '')
    .join('');
}

describe('generateBaziChart', () => {
  it('builds four pillars and five-element balance from birth info', () => {
    const chart = generateBaziChart({
      year: 1990,
      month: 5,
      day: 18,
      hour: 5,
      gender: 'male',
      name: '测试命例',
      city: '杭州',
      targetYear: 2026,
      targetMonth: 5,
      targetDay: 15,
      targetHour: 12,
      targetMinute: 0,
    });

    expect(chart.pillars.map(pillar => pillar.ganZhi)).toEqual(['庚午', '辛巳', '癸未', '丁巳']);
    expect(chart.pillars[0]).toMatchObject({
      tenGodStem: '正印',
      tenGodBranch: '偏财',
    });
    expect(chart.pillars[0].hiddenStemProfiles[0]).toMatchObject({
      stem: '丁',
      tenGod: '偏财',
      qi: '本气',
      weight: expect.any(Number),
    });
    expect(chart.pillars[2].hiddenStemProfiles.map(item => item.qi)).toEqual(['本气', '中气', '余气']);
    expect(chart.dayMaster.stem).toBe('癸');
    expect(chart.dayMaster.element).toBe('水');
    expect(chart.elements.reduce((sum, item) => sum + item.count, 0)).toBeGreaterThan(8);
    expect(chart.elements.map(item => item.name)).toEqual(['木', '火', '土', '金', '水']);
    expect(chart.insights).toHaveLength(4);
    expect(chart.usefulElements.length).toBeGreaterThan(0);
    expect(chart.luck.startSolar).toBe('1996-08-28');
    expect(chart.luck.currentDaYun?.ganZhi).toBe('甲申');
    expect(chart.luck.currentDaYun?.yearRange).toBe('2016-2025');
    expect(chart.luck.currentDaYun?.startDate).toBe('2016-08-28');
    expect(chart.luck.currentDaYun?.endDateExclusive).toBe('2026-08-28');
    expect(chart.luck.currentDaYun?.tenGodBranch).toBe('正印');
    expect(chart.luck.annualFortunes.find(year => year.year === 2026)).toMatchObject({
      year: 2026,
      ganZhi: '丙午',
      age: 37,
      tenGodBranch: '偏财',
    });
    expect(chart.luck.annualFortunes).toHaveLength(10);
    expect(chart.luck.currentAnnual).toMatchObject({
      year: 2026,
      ganZhi: '丙午',
    });
    expect(chart.luck.currentLiuYue).toMatchObject({
      month: 4,
      ganZhi: '癸巳',
      tenGodBranch: '正财',
    });
    expect(chart.luck.monthlyFortunes).toHaveLength(12);
    expect(chart.luck.auxiliaryPillars.map(pillar => pillar.label)).toEqual(['大运', '流年', '流月', '流日', '流时']);
    expect(chart.luck.auxiliaryPillars.map(pillar => pillar.ganZhi)).toEqual(['甲申', '丙午', '癸巳', '己丑', '庚午']);
    expect(chart.luck).toMatchObject({
      currentHour: 12,
      currentMinute: 0,
      currentLiuRi: { key: 'liuri', ganZhi: '己丑' },
      currentLiuShi: { key: 'liushi', ganZhi: '庚午' },
    });
    expect(chart.luck.currentDaYunNote).toMatchObject({
      ganZhi: '甲申',
      tenGod: '伤官',
    });
    expect(chart.luck.currentDaYunNote?.evidence).toContain('当前大运甲申');
    expect(chart.luck.annualNotes.find(note => note.label === '2026流年')).toMatchObject({
      label: '2026流年',
      ganZhi: '丙午',
      tenGod: '正财',
    });
    expect(chart.luck.annualNotes.find(note => note.label === '2026流年')?.opportunity).toContain('预算');
    expect(chart.luck.annualNotes.find(note => note.label === '2026流年')?.caution).toContain('投资操作指令');
    expect(chart.luck.relations.length).toBeGreaterThan(0);
    expect(chart.luck.relations[0]).toMatchObject({
      title: expect.any(String),
      note: expect.any(String),
    });
    expect(chart.luck.relations.map(relation => relation.pattern)).toContain('巳申合水');
    expect(chart.luck.relations.find(relation => relation.pattern === '巳申合水')?.note).toContain('是否成化');
    const siShenRelations = chart.luck.relations.filter(relation => relation.pattern === '巳申合水');
    expect(siShenRelations).toHaveLength(3);
    expect(siShenRelations.flatMap(relation => relation.participants).join('')).toMatch(/月柱.*时柱|时柱.*月柱/);
    expect(chart.luck.relations.map(relation => relation.pattern)).not.toContain('子午冲');
    expect(chart.luck.relations.map(relation => relation.pattern)).toContain('丑午害');
    expect(chart.luck.relations.find(relation => relation.pattern === '丑午害')?.participants.join('')).toContain('流日');
    expect(chart.luck.luckCurve).toHaveLength(10);
    expect(chart.luck.luckCurves.overall).toHaveLength(10);
    expect(chart.luck.luckCurves.career[0]).toMatchObject({
      domain: 'career',
      drivers: expect.any(Array),
    });
    expect(chart.luck.luckCurves.health[0].note).toContain('身心节律');
    expect(chart.healthReference.title).toBe('生活节律自检');
    expect(chart.healthReference.safetyNote).toContain('不是医学诊断');
    expect(chart.luck.luckCurve.find(point => point.year === 2026)).toMatchObject({
      year: 2026,
      ganZhi: '丙午',
      tenGod: '正财',
      score: expect.any(Number),
    });
  });

  it('keeps unknown time charts clear and non-deterministic about the hour pillar', () => {
    const chart = generateBaziChart({
      year: 1990,
      month: 5,
      day: 18,
      hour: 0,
      gender: 'female',
      unknownTime: true,
      targetYear: 2026,
    });
    const knownTimeChart = generateBaziChart({
      year: 1990,
      month: 5,
      day: 18,
      hour: 0,
      gender: 'female',
      unknownTime: false,
      targetYear: 2026,
    });
    const unknownElementTotal = chart.elements.reduce((sum, item) => sum + item.count, 0);
    const knownElementTotal = knownTimeChart.elements.reduce((sum, item) => sum + item.count, 0);
    const reading = buildBaziLocalReading(chart, '请看性情结构');

    expect(chart.pillars[3].label).toBe('时柱');
    expect(chart.pillars[3].isApproximate).toBe(true);
    expect(chart.elementBasis).toBe('three-pillars-estimate');
    expect(chart.uncertaintyNotes.join('')).toContain('不参与五行百分比');
    expect(chart.elements).not.toEqual(knownTimeChart.elements);
    expect(unknownElementTotal).toBeLessThan(knownElementTotal);
    expect(chart.summary).toContain('时辰不详');
    expect(chart.summary).toContain('三柱估算');
    expect(chart.luck.relations.every(relation => relation.participants.every(item => !item.startsWith('时柱')))).toBe(true);
    expect(chart.luck.startSolar).toBe('待时辰确认');
    expect(reading).toContain('五行百分比为年、月、日三柱估算');
    expect(reading).toContain('时柱仅暂排，不纳入评分');

    const parsed = parseBaziBirthInfo({
      year: 1990,
      month: 5,
      day: 18,
      hour: 9,
      clockHour: 18,
      clockMinute: 45,
      gender: 'female',
      unknownTime: true,
    });
    expect(parsed).toMatchObject({
      birthInfo: { hour: 0, unknownTime: true, clockHour: undefined, clockMinute: undefined },
    });
  });

  it('keeps minute precision across a solar-term boundary', () => {
    const before = generateBaziChart({
      year: 2012,
      month: 9,
      day: 7,
      hour: 7,
      clockHour: 13,
      clockMinute: 28,
      gender: 'male',
    });
    const after = generateBaziChart({
      year: 2012,
      month: 9,
      day: 7,
      hour: 7,
      clockHour: 13,
      clockMinute: 30,
      gender: 'male',
    });

    expect(before.pillars[1].ganZhi).toBe('戊申');
    expect(after.pillars[1].ganZhi).toBe('己酉');
    expect(before.solarText).toContain('13:28');
    expect(after.solarText).toContain('13:30');
  });

  it('uses one late-rat-hour day switch without crossing solar terms twice', () => {
    const beforeLateRat = generateBaziChart({
      year: 1988, month: 2, day: 15, hour: 11,
      clockHour: 22, clockMinute: 59, gender: 'male',
    });
    const lateRat = generateBaziChart({
      year: 1988, month: 2, day: 15, hour: 12,
      clockHour: 23, clockMinute: 30, gender: 'male',
    });
    const midnight = generateBaziChart({
      year: 1988, month: 2, day: 16, hour: 0,
      clockHour: 0, clockMinute: 0, gender: 'male',
    });
    const beforeLiChun = generateBaziChart({
      year: 2024, month: 2, day: 3, hour: 12,
      clockHour: 23, clockMinute: 30, gender: 'male',
    });

    expect(beforeLateRat.pillars.map(pillar => pillar.ganZhi)).toEqual(['戊辰', '甲寅', '庚子', '丁亥']);
    expect(lateRat.pillars.map(pillar => pillar.ganZhi)).toEqual(['戊辰', '甲寅', '辛丑', '戊子']);
    expect(midnight.pillars.map(pillar => pillar.ganZhi)).toEqual(['戊辰', '甲寅', '辛丑', '戊子']);
    expect(beforeLiChun.pillars.slice(0, 2).map(pillar => pillar.ganZhi)).toEqual(['癸卯', '乙丑']);
  });

  it('keeps solar-term year and month pillars on the civil-time instant', () => {
    const chengduAfterLiChun = generateBaziChart({
      year: 2024, month: 2, day: 4, hour: 8,
      clockHour: 17, clockMinute: 0, longitude: 104.07, gender: 'male',
    });

    expect(chengduAfterLiChun.pillars.slice(0, 2).map(pillar => pillar.ganZhi)).toEqual(['甲辰', '丙寅']);
    expect(chengduAfterLiChun.methodology.timeBasis).toContain('年、月柱以民用时刻');
    expect(chengduAfterLiChun.methodology.timeBasis).toContain('日、时柱');
  });

  it('switches the observed day pillar at 23:00 under sect one', () => {
    const base = {
      year: 1990, month: 5, day: 18, hour: 5,
      clockHour: 10, clockMinute: 0, gender: 'male' as const,
      targetYear: 2026, targetMonth: 5, targetDay: 15,
    };
    const beforeZi = generateBaziChart({ ...base, targetHour: 22, targetMinute: 59 });
    const atZi = generateBaziChart({ ...base, targetHour: 23, targetMinute: 0 });

    expect(beforeZi.luck.currentLiuRi?.ganZhi).toBe('己丑');
    expect(beforeZi.luck.currentLiuShi?.ganZhi).toBe('乙亥');
    expect(atZi.luck.currentLiuRi?.ganZhi).toBe('庚寅');
    expect(atZi.luck.currentLiuShi?.ganZhi).toBe('丙子');
  });

  it('switches the current decade on its complete start date', () => {
    const base = {
      year: 1990, month: 5, day: 18, hour: 5,
      clockHour: 10, clockMinute: 0, gender: 'male' as const,
      targetYear: 2026, targetMonth: 8,
    };
    const dayBefore = generateBaziChart({ ...base, targetDay: 27 });
    const startDay = generateBaziChart({ ...base, targetDay: 28 });

    expect(dayBefore.luck.currentDaYun?.ganZhi).toBe('甲申');
    expect(startDay.luck.currentDaYun?.ganZhi).toBe('乙酉');
    expect(startDay.luck.currentDaYun?.startDate).toBe('2026-08-28');
  });

  it('uses one observed flow-year object before Li Chun and labels same stems as peer', () => {
    const beforeLiChun = generateBaziChart({
      year: 1990, month: 5, day: 18, hour: 5,
      clockHour: 10, clockMinute: 0, gender: 'male',
      targetYear: 2026, targetMonth: 1, targetDay: 15,
    });
    const sameStemYear = generateBaziChart({
      year: 1990, month: 5, day: 18, hour: 5,
      clockHour: 10, clockMinute: 0, gender: 'male',
      targetYear: 2023, targetMonth: 7, targetDay: 1,
    });

    expect(beforeLiChun.luck.currentAnnual?.ganZhi).toBe('乙巳');
    expect(beforeLiChun.luck.currentAnnual?.age).toBe(36);
    expect(beforeLiChun.luck.annualFortunes.find(year => year.year === 2026)?.ganZhi).toBe('乙巳');
    expect(beforeLiChun.luck.luckCurve.find(year => year.year === 2026)?.ganZhi).toBe('乙巳');
    expect(sameStemYear.luck.currentAnnual?.ganZhi).toBe('癸卯');
    expect(sameStemYear.luck.currentAnnual?.tenGodStem).toBe('比肩');
    expect(sameStemYear.luck.auxiliaryPillars.find(pillar => pillar.key === 'liunian')?.tenGodStem).toBe('比肩');
  });

  it('suppresses a unique luck direction when unknown time crosses the year boundary', () => {
    const chart = generateBaziChart({
      year: 2024, month: 2, day: 4, hour: 0,
      gender: 'male', unknownTime: true, targetYear: 2026,
    });

    expect(chart.luck.direction).toBe('待确认');
    expect(chart.luck.daYuns).toEqual([]);
    expect(chart.luck.currentDaYun).toBeUndefined();
    expect(chart.pillars[0].isApproximate).toBe(true);
    expect(chart.pillars[1].isApproximate).toBe(true);
    expect(chart.uncertaintyNotes.join('')).toContain('年柱与大运顺逆均待时刻确认');
  });

  it('builds a classics-backed local reading for AI fallback context', () => {
    const chart = generateBaziChart({
      year: 1990,
      month: 5,
      day: 18,
      hour: 5,
      gender: 'male',
      targetYear: 2026,
      targetMonth: 5,
      targetDay: 15,
      targetHour: 12,
      targetMinute: 0,
    });

    const prompt = '请结合大运流年、合冲刑害、岁运结构线和经典依据，详解事业财运';
    const reading = buildBaziLocalReading(chart, prompt);

    expect(reading).toContain('癸水日主');
    expect(reading).toContain('庚午、辛巳、癸未、丁巳');
    expect(reading).toContain('当前大运：甲申');
    expect(reading).toContain('2026年丙午');
    expect(reading).toContain('当前大运提示：甲申为伤官');
    expect(reading).toContain('2026流年提示：丙午为正财');
    expect(reading).toContain('合冲刑害：');
    expect(reading).toContain('岁运结构线：');
    expect(reading).toContain('《子平真诠》');
    expect(reading).toContain('《三命通会》');
    expect(reading).toContain('资料卡《');
    expect(reading).toContain('资料卡状态：');
    expect(reading).toMatch(/原文短摘|编校摘要/);
    expect(reading).toContain('来源《子平真诠》');
    expect(reading).toContain('本地状态：原则索引、原文短摘与编校摘要');
    expect(reading).toContain('用法：');
    expect(reading).toContain('边界：');
    expect(reading).toContain('不构成医疗、法律、投资');

    const compact = compactBaziChart(chart);
    expect(compact.classicSources).toHaveLength(8);
    expect(compact.pillars[0].tenGodBranch).toBe('偏财');
    expect(compact.pillars[0].hiddenStemProfiles[0].qi).toBe('本气');
    expect(compact.luck.relations.length).toBeGreaterThan(0);
    expect(compact.luck.luckCurve).toHaveLength(10);
    expect(compact.luck.luckCurves.health[0].domain).toBe('health');
    expect(compact.healthReference.safetyNote).toContain('医生');
    expect('solarText' in compact).toBe(false);
    expect('lunarText' in compact).toBe(false);
    expect('startSolar' in compact.luck).toBe(false);
    const redactedReading = buildBaziLocalReading(chart, prompt, { redactBirth: true });
    expect(redactedReading).not.toContain(chart.solarText);
    expect(redactedReading).not.toContain(chart.luck.startSolar);
  });

  it('keeps each local classic entry scoped with usage and boundary notes', () => {
    const entries = getAllBaziClassicEntries();

    expect(entries.map(entry => entry.source)).toEqual([
      '子平真诠',
      '滴天髓',
      '三命通会',
      '渊海子平',
      '穷通宝鉴',
      '神峰通考',
      '五行精纪',
      '李虚中命书',
    ]);
    for (const entry of entries) {
      expect(entry.principle.length).toBeGreaterThan(10);
      expect(entry.usage.length).toBeGreaterThan(10);
      expect(entry.boundary.length).toBeGreaterThan(10);
    }
  });

  it('searches local classic passage cards by topic and chart context', () => {
    const chart = generateBaziChart({
      year: 1990,
      month: 5,
      day: 18,
      hour: 5,
      gender: 'male',
      targetYear: 2026,
    });
    const passages = getAllBaziClassicPassages();
    const timingHits = searchBaziClassicPassages('流年 大运 岁运', chart, 3);
    const wealthHits = searchBaziClassicPassages('财官 正财', chart, 3);

    expect(passages.length).toBeGreaterThanOrEqual(20);
    expect(timingHits.some(item => ['sanming-timing', 'sanming-timing-original'].includes(item.id))).toBe(true);
    expect(wealthHits.some(item => item.keywords.includes('正财'))).toBe(true);
    for (const passage of passages) {
      expect(passage.source).toBeTruthy();
      expect(passage.excerpt.length).toBeGreaterThan(2);
      expect(['原文短摘', '编校摘要']).toContain(passage.textType);
      expect(passage.sourceUrl).toMatch(/^https:\/\//);
      expect(passage.chartUse).toContain('用于');
      expect(passage.boundary.length).toBeGreaterThan(10);
      expect(getBaziClassicSource(passage.source)?.reliability).toBeTruthy();
    }
  });

  it('tracks external source status for bazi classics without treating excerpts as a full corpus', () => {
    const sources = getAllBaziClassicSources();

    expect(sources.map(source => source.source)).toEqual([
      '子平真诠',
      '滴天髓',
      '三命通会',
      '渊海子平',
      '穷通宝鉴',
      '神峰通考',
      '五行精纪',
      '李虚中命书',
    ]);
    expect(sources.filter(source => source.accessStatus === '外部全文入口')).toHaveLength(7);
    expect(sources.find(source => source.source === '子平真诠')).toMatchObject({
      accessStatus: '外部全文入口',
      reliability: '评注本，需区分原论与评注',
    });
    expect(sources.find(source => source.source === '穷通宝鉴')).toMatchObject({
      sourceType: '中國哲學書電子化計劃',
      reliability: '底本未标，需逐条校勘',
    });
    expect(sources.find(source => source.source === '李虚中命书')?.accessStatus).toBe('外部图文入口');
    for (const source of sources) {
      expect(source.sourceUrl).toMatch(/^https:\/\//);
      expect(source.localStatus).toContain('原文短摘');
      expect(source.note.length).toBeGreaterThan(15);
    }
  });

  it('searches the bazi library strictly without returning unrelated fallback cards', () => {
    const remedyHits = searchBaziClassicLibrary('病药');
    const sourceHits = searchBaziClassicLibrary('李虚中 四时');

    expect(remedyHits.map(hit => hit.id)).toContain('shenfeng-remedy-original');
    expect(sourceHits.some(hit => hit.source === '李虚中命书')).toBe(true);
    expect(searchBaziClassicLibrary('完全不存在的资料词')).toEqual([]);
  });

  it('builds topic-specific classic queries and AI prompt drafts from insight cards', () => {
    const relationship = {
      id: 'relationship',
      title: '感情关系',
      summary: '八字关系判断不只看单一配偶星，更要看五行流通、情绪表达和现实边界。',
    } as const;
    const career = {
      id: 'career',
      title: '事业财气',
      summary: '先看日主能否承载财官，再看食伤与印星是否成路。',
    } as const;

    expect(getBaziInsightClassicQuery(relationship)).toContain('合冲');
    expect(getBaziInsightClassicQuery(career)).toContain('财官');

    const prompt = buildBaziInsightAiPrompt(relationship, 2026);

    expect(prompt).toContain('感情关系');
    expect(prompt).toContain('2026年大运流年');
    expect(prompt).toContain('盘面依据');
    expect(prompt).not.toMatch(/本地经典依据|伪造|内部|提示词/);
  });

  it('builds a copyable review note with chart, topic, source status, and safety boundaries', () => {
    const chart = generateBaziChart({
      year: 1990,
      month: 5,
      day: 18,
      hour: 5,
      gender: 'male',
      targetYear: 2026,
    });
    const relationship = chart.insights.find(insight => insight.id === 'relationship');

    const note = buildBaziReviewNote(chart, relationship);

    expect(note).toContain('玄枢八字复盘摘要');
    expect(note).toContain('庚午、辛巳、癸未、丁巳');
    expect(note).toContain('当前主题：感情关系');
    expect(note).toContain('资料卡《');
    expect(note).toContain('版本/状态');
    expect(note).toContain('来源状态');
    expect(note).toContain('需逐条校勘');
    expect(note).toMatch(/原文短摘|编校摘要/);
    expect(note).toContain('不构成医疗、法律、投资');
  });

  it('parses bazi interpret requests from birth info instead of trusting client charts', () => {
    const parsed = parseBaziInterpretRequest({
      birthInfo: {
        year: 1990,
        month: 5,
        day: 18,
        hour: 5,
        gender: 'male',
        unknownTime: false,
      },
      targetYear: 2026,
      targetMonth: 5,
      targetDay: 15,
      targetHour: 9,
      targetMinute: 30,
      messages: [
        { role: 'user', content: '请看事业财运' },
        { role: 'assistant', content: '上一轮回答' },
        { role: 'user', content: '再看感情关系' },
      ],
    });

    expect('error' in parsed).toBe(false);
    if ('error' in parsed) return;
    expect(parsed.birthInfo).toMatchObject({
      year: 1990,
      month: 5,
      day: 18,
      hour: 5,
      gender: 'male',
      targetYear: 2026,
      targetMonth: 5,
      targetDay: 15,
      targetHour: 9,
      targetMinute: 30,
    });
    expect(generateBaziChart(parsed.birthInfo).pillars.map(pillar => pillar.ganZhi)).toEqual([
      '庚午',
      '辛巳',
      '癸未',
      '丁巳',
    ]);
    expect(parsed.messages).toHaveLength(3);
    expect(parsed.messages[2]).toMatchObject({ role: 'user', content: '再看感情关系' });

    const chartOnly = parseBaziInterpretRequest({ chart: generateBaziChart(parsed.birthInfo) });
    expect(chartOnly).toMatchObject({ error: '出生信息不完整' });
    expect(parseBaziInterpretRequest({
      birthInfo: { year: 1990, month: 5, day: 18, hour: 5, gender: 'male' },
      targetHour: 24,
      targetMinute: 0,
    })).toMatchObject({ error: '观察时刻请使用 00:00-23:59' });
  });

  it('limits bazi interpret chat history size and message length', () => {
    const longText = '事业'.repeat(700);
    const messages = sanitizeBaziMessages([
      { role: 'user', content: '第一条会被截掉' },
      { role: 'assistant', content: '第二条会被保留' },
      { role: 'user', content: '第三条' },
      { role: 'user', content: '第四条' },
      { role: 'assistant', content: '第五条' },
      { role: 'user', content: '第六条' },
      { role: 'user', content: longText },
      { role: 'system', content: '系统角色会降为用户' },
      { role: 'user', content: '   ' },
    ]);

    expect(messages).toHaveLength(6);
    expect(messages[0]).toMatchObject({ role: 'user', content: '第三条' });
    expect(messages[4].content).toHaveLength(1200);
    expect(messages[5]).toMatchObject({ role: 'user', content: '系统角色会降为用户' });
  });

  it('returns local bazi SSE interpretation only when fallback is explicitly enabled', async () => {
    const previousFallback = process.env.AI_ALLOW_LOCAL_FALLBACK;
    process.env.AI_ALLOW_LOCAL_FALLBACK = '1';
    const previousEnv = Object.fromEntries(AI_ENV_KEYS.map(key => [key, process.env[key]]));
    for (const key of AI_ENV_KEYS) delete process.env[key];
    process.env.AI_PROVIDER = 'deepseek';

    try {
      const response = await postBaziInterpret(new Request('http://localhost/api/bazi/interpret', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'http://localhost' },
        body: JSON.stringify({
          birthInfo: {
            year: 1990,
            month: 5,
            day: 18,
            hour: 5,
            gender: 'male',
            unknownTime: false,
          },
          targetYear: 2030,
          targetMonth: 8,
          targetDay: 13,
          targetHour: 9,
          targetMinute: 30,
          messages: [{ role: 'user', content: '请结合大运流年、合冲刑害、岁运结构线和经典依据，详解事业财运' }],
        }),
      }));
      const body = await response.text();
      const text = readSseText(body);

      expect(response.status).toBe(200);
      expect(response.headers.get('Content-Type')).toContain('text/event-stream');
      expect(response.headers.get('X-AI-Provider')).toBe('local-fallback');
      expect(response.headers.get('X-AI-Model')).toBe('bazi-local-reading');
      expect(response.headers.get('X-AI-Degraded-Reason')).toBe('missing-api-config');
      expect(body).toContain('data: [DONE]');
      expect(text).toContain('2030年庚戌');
      expect(text).toContain('2030流年提示');
      expect(text).toContain('流日');
      expect(text).toContain('流时');
      expect(text).toContain('2030.08.13 09:30');
      expect(text).toContain('经典依据');
      expect(text).toContain('资料卡状态');
      expect(text).toMatch(/原文短摘|编校摘要/);
      expect(text).toContain('不构成医疗、法律、投资');
    } finally {
      if (previousFallback === undefined) delete process.env.AI_ALLOW_LOCAL_FALLBACK;
      else process.env.AI_ALLOW_LOCAL_FALLBACK = previousFallback;
      for (const key of AI_ENV_KEYS) {
        const value = previousEnv[key];
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });

  it('falls back to local bazi interpretation when the configured AI provider times out', async () => {
    const previousFallback = process.env.AI_ALLOW_LOCAL_FALLBACK;
    process.env.AI_ALLOW_LOCAL_FALLBACK = '1';
    const previousEnv = Object.fromEntries(AI_ENV_KEYS.map(key => [key, process.env[key]]));
    const originalFetch = globalThis.fetch;
    process.env.AI_PROVIDER = 'deepseek';
    process.env.AI_PROVIDER_TIMEOUT_MS = '1';
    process.env.DEEPSEEK_API_KEY = 'test-key';
    delete process.env.OPENAI_API_KEY;
    delete process.env.KIMI_API_KEY;

    globalThis.fetch = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      const signal = init?.signal;
      if (signal?.aborted) {
        reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
        return;
      }
      signal?.addEventListener('abort', () => {
        reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
      }, { once: true });
    })) as typeof fetch;

    try {
      const response = await postBaziInterpret(new Request('http://localhost/api/bazi/interpret', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'http://localhost' },
        body: JSON.stringify({
          birthInfo: {
            year: 1990,
            month: 5,
            day: 18,
            hour: 5,
            gender: 'male',
            unknownTime: false,
          },
          targetYear: 2030,
          messages: [{ role: 'user', content: '如果 API 很慢，请先给本地解读' }],
        }),
      }));
      const text = readSseText(await response.text());

      expect(response.status).toBe(200);
      expect(response.headers.get('X-AI-Provider')).toBe('local-fallback');
      expect(response.headers.get('X-AI-Model')).toBe('bazi-local-reading');
      expect(response.headers.get('X-AI-Degraded-Reason')).toBe('provider-timeout');
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
      expect(text).toContain('2030流年提示');
    } finally {
      if (previousFallback === undefined) delete process.env.AI_ALLOW_LOCAL_FALLBACK;
      else process.env.AI_ALLOW_LOCAL_FALLBACK = previousFallback;
      globalThis.fetch = originalFetch;
      vi.restoreAllMocks();
      for (const key of AI_ENV_KEYS) {
        const value = previousEnv[key];
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });

  it('labels and deduplicates bazi history by birth data and target year', () => {
    const form = {
      name: '测试命例',
      year: '1990',
      month: '5',
      day: '18',
      clockHour: '10',
      clockMinute: '0',
      unknownTime: false,
      province: '浙江',
      city: '杭州',
      longitude: 120.2,
      gender: 'male' as const,
    };
    const entry: BaziHistoryEntry = {
      id: '1',
      label: buildBaziHistoryLabel(form, 2026, 5),
      form,
      targetYear: 2026,
      targetMonth: 5,
      savedAt: 1,
    };

    expect(entry.label).toContain('测试命例');
    expect(entry.label).toContain('观2026年5月');
    expect(isSameBaziForm(form, { ...form, name: ' 测试命例 ' })).toBe(true);
    expect(isSameBaziForm(form, { ...form, clockMinute: '15' })).toBe(false);
    expect(isSameBaziHistoryEntry(entry, form, 2026, 5)).toBe(true);
    expect(isSameBaziHistoryEntry(entry, form, 2026, 6)).toBe(false);
    expect(isSameBaziHistoryEntry(entry, form, 2027)).toBe(false);
    expect(isSameBaziHistoryEntry(entry, { ...form, name: '另一个命例' }, 2026)).toBe(false);
    expect(isSameBaziHistoryEntry(entry, { ...form, city: '宁波', longitude: 121.55 }, 2026)).toBe(false);
  });
});
