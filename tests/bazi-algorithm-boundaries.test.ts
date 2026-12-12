import { describe, expect, it } from 'vitest';
import { generateBaziChart } from '@/lib/bazi/algorithm';
import { parseBaziBirthInfo } from '@/lib/bazi/request';
import type { BaziBirthInfo } from '@/lib/bazi/types';

const base: BaziBirthInfo = {
  year: 1990, month: 5, day: 18, hour: 5, clockHour: 10, clockMinute: 0, gender: 'male',
  targetYear: 2026, targetMonth: 5, targetDay: 15, targetHour: 12, targetMinute: 0,
};

function chart(changes: Partial<BaziBirthInfo> = {}) {
  const parsed = parseBaziBirthInfo({ ...base, ...changes });
  if ('error' in parsed) throw new Error(parsed.error);
  return generateBaziChart(parsed.birthInfo);
}

describe('八字节气年与交运日期', () => {
  it('出生年立春前取上一节气年的丑月，不回退到正月', () => {
    const { luck } = chart({ year: 2024, month: 1, day: 12, targetYear: 2024, targetMonth: 1 });
    expect(luck.currentAnnual?.ganZhi).toBe('癸卯');
    expect(luck.currentLiuYue).toMatchObject({
      ganZhi: '乙丑', month: 12, isCurrent: true, tenGodStem: '比肩',
      representativeYear: 2024, representativeMonth: 1,
    });
    expect(luck.monthlyFortunes.filter(item => item.isCurrent)).toEqual([luck.currentLiuYue]);
    expect(luck.auxiliaryPillars.find(item => item.key === 'liuyue')?.ganZhi).toBe('乙丑');
  });

  it('流月代表日回查同一节气年，跨年小寒前后仍连续', () => {
    const { luck } = chart({ targetYear: 2024, targetMonth: 1, targetDay: 5 });
    expect(luck.currentLiuYue?.ganZhi).toBe('甲子');
    expect(luck.monthlyFortunes).toHaveLength(12);
    for (const item of luck.monthlyFortunes) {
      const next = chart({
        targetYear: item.representativeYear, targetMonth: item.representativeMonth, targetDay: item.representativeDay,
      }).luck;
      expect(next.currentAnnual?.ganZhi).toBe(item.annualGanZhi);
      expect(next.currentLiuYue?.ganZhi).toBe(item.ganZhi);
    }
  });

  it('立春前的流年列表、虚岁、十神、大运均与按同月日点选一致', () => {
    const { luck } = chart({ targetMonth: 1 });
    expect(luck.annualFortunes).toHaveLength(10);
    expect(luck.annualFortunes.at(-2)).toMatchObject({ year: 2025, ganZhi: '甲辰', age: 35 });
    expect(luck.annualFortunes.at(-1)).toMatchObject({ year: 2026, ganZhi: '乙巳', age: 36 });
    expect(luck.annualNotes.find(note => note.ganZhi === '乙巳')?.label).toBe('2026流年');
    for (const item of luck.annualFortunes) {
      const next = chart({ targetYear: item.year, targetMonth: 1 }).luck;
      expect(item).toEqual(next.currentAnnual);
      expect(next.currentDaYun?.ganZhi).toBe(luck.currentDaYun?.ganZhi);
      expect(luck.luckCurve.find(point => point.year === item.year)?.tenGod).toBe(item.tenGodStem);
    }
  });

  it('春节前出生不在流年列表混用公历虚岁', () => {
    const birth = { month: 1, day: 23 };
    const { luck } = chart(birth);
    expect(luck.currentDaYun?.startDate).toBe('2025-11-23');
    expect(luck.annualFortunes[0]).toMatchObject({ year: 2026, age: 38 });
    const december = chart({ ...birth, targetMonth: 12 }).luck;
    expect(december.annualFortunes.slice(0, 3).map(item => [item.year, item.age]))
      .toEqual([[2025, 37], [2026, 38], [2027, 39]]);
  });

  it('按节气交接秒数判断分钟起点，交节提示与当前柱一致', () => {
    const date = { targetYear: 2024, targetMonth: 2, targetDay: 4, targetHour: 16 };
    const before = chart({ ...date, targetMinute: 27 }).luck;
    const after = chart({ ...date, targetMinute: 28 }).luck;
    expect(before.observationNote).toContain('16:27:07');
    expect(before.observationNote).toContain('16:27:00');
    expect([before.currentAnnual?.ganZhi, before.currentLiuYue?.ganZhi]).toEqual(['癸卯', '乙丑']);
    expect([after.currentAnnual?.ganZhi, after.currentLiuYue?.ganZhi]).toEqual(['甲辰', '丙寅']);
    const birth = chart({ year: 2024, month: 2, day: 4, clockHour: 16, clockMinute: 27 });
    expect(birth.uncertaintyNotes.join('')).toContain('16:27:07');
    expect(birth.luck.observationNote).toContain('16:27:07');
    expect(birth.pillars[0].ganZhi).toBe('癸卯');
    expect(birth.pillars.slice(0, 2).every(p => p.isApproximate)).toBe(true);
    expect(birth.luck.direction).toBe('待确认');
    expect(birth.luck.daYuns).toEqual([]);
    const afterBirth = chart({ year: 2024, month: 2, day: 4, clockHour: 16, clockMinute: 28 });
    expect(afterBirth.pillars.slice(0, 2).some(p => p.isApproximate)).toBe(false);
    expect(afterBirth.luck.direction).not.toBe('待确认');
  });

  it('交运日按完整日期切换，不把当年尚未交运的观察点计入新运', () => {
    const before = chart({ targetMonth: 8, targetDay: 27 }).luck;
    const after = chart({ targetMonth: 8, targetDay: 28, targetHour: 0 }).luck;
    expect(before.currentDaYun).toMatchObject({ ganZhi: '甲申', endDateExclusive: '2026-08-28' });
    expect(after.currentDaYun).toMatchObject({ ganZhi: '乙酉', startDate: '2026-08-28' });
    expect(chart({ targetYear: 2025 }).luck.annualFortunes[0].year).toBe(2017);
    expect(after.annualFortunes[0]).toEqual(after.currentAnnual);
  });

  it('第九运末年及之后仍有流月，不能回落到童限', () => {
    for (const targetYear of [2086, 2090]) {
      const { luck } = chart({ targetYear });
      expect(luck.currentDaYun?.index).toBe(targetYear === 2086 ? 9 : 10);
      expect(luck.currentAnnual?.daYunGanZhi).toBe(luck.currentDaYun?.ganZhi);
      expect(luck.monthlyFortunes).toHaveLength(12);
      expect(luck.currentLiuYue?.isCurrent).toBe(true);
    }
  });

  it('同年起运的童限不显示倒序年龄，跨运流年不套用童限', () => {
    const { luck } = chart({
      year: 2012, month: 9, day: 7, clockHour: 12,
      targetYear: 2012, targetMonth: 9, targetDay: 10,
    });
    expect(luck.currentDaYun).toMatchObject({
      isBeforeStart: true, endDateExclusive: '2012-09-17', yearRange: '2012-2012', ageRange: '1-1岁',
    });
    expect(luck.annualFortunes[1].daYunGanZhi).toBe('己酉');
    expect(luck.luckCurve[1]).toEqual(
      chart({ year: 2012, month: 9, day: 7, clockHour: 12, targetYear: 2013, targetMonth: 9, targetDay: 10 })
        .luck.luckCurve.find(item => item.year === 2013),
    );
  });

  it('闰日交运在平年取月末，之后的闰年仍以原交运日为准', () => {
    const birth = { year: 1920, month: 2, day: 29, gender: 'female' as const, targetMonth: 2 };
    const early = chart({ ...birth, targetYear: 1938, targetDay: 27 }).luck;
    const start = chart({ ...birth, targetYear: 1938, targetDay: 28 }).luck;
    const next = chart({ ...birth, targetYear: 1948, targetDay: 29 }).luck;
    expect(early.startSolar).toBe('1928-02-29');
    expect(early.currentDaYun?.endDateExclusive).toBe('1938-02-28');
    expect(start.currentDaYun).toMatchObject({ startDate: '1938-02-28', endDateExclusive: '1948-02-29' });
    expect(start.annualFortunes).toHaveLength(10);
    expect(start.annualFortunes[0]).toEqual(start.currentAnnual);
    const last = chart({ ...birth, targetYear: 1948, targetDay: 28 }).luck;
    expect(last.annualFortunes).toHaveLength(10);
    expect(last.annualFortunes.at(-1)).toEqual(last.currentAnnual);
    expect(next.currentDaYun?.startDate).toBe('1948-02-29');
    expect(next.daYuns.filter(item => item.isCurrent)).toHaveLength(1);
  });

  it('出生前不输出负虚岁或把尚未出生当成童限', () => {
    const { luck } = chart({ targetYear: 1988 });
    expect(luck.currentAnnual).toBeUndefined();
    expect(luck.currentDaYun).toBeUndefined();
    expect(luck.annualFortunes).toEqual([]);
    expect(luck.observationNote).toContain('早于出生');
    const sameDay = { targetYear: 1990, targetDay: 18 };
    expect(chart({ ...sameDay, targetHour: 9, targetMinute: 59 }).luck.currentAnnual).toBeUndefined();
    expect(chart({ ...sameDay, targetHour: 10 }).luck.currentAnnual?.age).toBe(1);
  });

  it('观察年份边界保留当前流年，不生成无法点选的跨界年份', () => {
    for (const targetYear of [1900, 2100]) {
      const { luck } = chart({ year: 1800, targetYear });
      expect(luck.currentAnnual?.year).toBe(targetYear);
      expect(luck.annualFortunes.every(x => x.year >= 1900 && x.year <= 2100)).toBe(true);
    }
  });
});

describe('八字出生瞬时与日界', () => {
  it('跨节时命身宫只使用定盘后的年干、月支、时支', () => {
    const birth = { year: 2024, month: 2, day: 4, clockHour: 16, clockMinute: 30 };
    const local = chart({ ...birth, longitude: 104.07 });
    const standard = chart(birth);
    expect(local.pillars.map(p => p.ganZhi)).toEqual(['甲辰', '丙寅', '戊戌', '庚申']);
    expect(local.pillars).toEqual(standard.pillars);
    expect([local.mingGong, local.shenGong]).toEqual([standard.mingGong, standard.shenGong]);
  });

  it('只提供偏移也按同一瞬时换算节气，春节跨日虚岁与所示农历一致', () => {
    const birth = { year: 2024, month: 2, day: 4, clockHour: 4, longitude: -75, utcOffsetMinutes: -300 };
    const local = chart(birth);
    expect(local.pillars.map(p => p.ganZhi)).toEqual(['甲辰', '丙寅', '戊戌', '甲寅']);
    expect(local.luck.direction).toBe('顺行');
    expect(local.luck.startSolar).toBe(chart({ year: 2024, month: 2, day: 4, clockHour: 17 }).luck.startSolar);
    const spring = chart({
      ...birth, day: 9, clockHour: 20, targetYear: 2024, targetMonth: 2, targetDay: 10, targetHour: 9,
      solarTermYear: 2024, solarTermMonth: 2, solarTermDay: 10, solarTermHour: 9, solarTermMinute: 0,
    });
    expect(spring.lunarText).toContain('正月初一');
    expect(spring.luck.currentAnnual?.age).toBe(1);
  });

  it('西部经度时辰不详只报告真正可达的日柱', () => {
    const west = chart({ longitude: 104.07, unknownTime: true });
    expect(west.uncertaintyNotes.join('')).toContain('壬午');
    expect(west.uncertaintyNotes.join('')).not.toContain('甲申');
    expect(chart({ longitude: 105, unknownTime: true }).pillars[2].isApproximate).toBe(false);
  });

  it('时区跨日时按出生地整日对应的北京时间区间检查立春', () => {
    const { luck } = chart({
      year: 2024, month: 2, day: 3, unknownTime: true, longitude: -157.85, utcOffsetMinutes: -600,
    });
    expect(luck.direction).toBe('待确认');
    expect(luck.currentDaYun).toBeUndefined();
  });

  it('仅时支索引不重复扣经度，流日流时不沿用出生地的经度', () => {
    const birth = { longitude: 87.62, hour: 10, clockHour: undefined, clockMinute: undefined };
    const before = chart({ ...birth, targetHour: 22, targetMinute: 59 });
    const atZi = chart({ ...birth, targetHour: 23 });
    const midnight = chart({ ...birth, targetDay: 16, targetHour: 0 });
    expect(before.pillars[3].branch).toBe('戌');
    const flow = (c: typeof before) => [c.luck.currentLiuRi?.ganZhi, c.luck.currentLiuShi?.ganZhi];
    expect(flow(before)).toEqual(['己丑', '乙亥']);
    expect(flow(atZi)).toEqual(['庚寅', '丙子']);
    expect(flow(midnight)).toEqual(flow(atZi));
  });

  it('只知申时且跨立春时不锁定方向，跨白露时也不锁定起运日', () => {
    const spring = chart({ year: 2024, month: 2, day: 4, clockHour: 16, sourceTimePrecision: 'shichen' });
    expect(spring.luck.direction).toBe('待确认');
    expect(spring.luck.daYuns).toEqual([]);
    const autumn = chart({ year: 2012, month: 9, day: 7, unknownTime: true, targetYear: 2020 });
    expect(autumn.luck.direction).toBe('顺行');
    expect(autumn.luck.currentDaYun).toBeUndefined();
    expect(autumn.luck.daYuns).toEqual([]);
    expect(autumn.luck.currentLiuYue?.isCurrent).toBe(true);
  });

  it('旧版仅时支输入也检查交节，但不混淆明确区分的早子、晚子', () => {
    const indexOnly = { clockHour: undefined, clockMinute: undefined };
    const spring = chart({ ...indexOnly, year: 2024, month: 2, day: 4, hour: 8 });
    expect(spring.luck.direction).toBe('待确认');
    expect(spring.solarText).toContain('时辰暂排');
    expect(spring.luck.daYuns).toEqual([]);
    for (const hour of [0, 12]) {
      const indexed = chart({ ...indexOnly, hour });
      const exact = chart({ clockHour: hour === 0 ? 0 : 23 });
      expect(indexed.pillars[2].ganZhi).toBe(exact.pillars[2].ganZhi);
      expect(indexed.pillars[2].isApproximate).toBe(false);
    }
  });

  it('只知子时保留早晚两种日柱，精确的地方平太阳时只换日一次', () => {
    const early = chart({ clockHour: 0 });
    const late = chart({ clockHour: 23 });
    const branch = chart({ clockHour: 0, sourceTimePrecision: 'shichen' });
    expect(branch.pillars[2].ganZhi).toBe(early.pillars[2].ganZhi);
    expect(branch.pillars[2].isApproximate).toBe(true);
    expect(branch.uncertaintyNotes.join('')).toContain(late.pillars[2].ganZhi);
    const local = { longitude: 104.07, day: 19, clockHour: 0 };
    expect(chart({ ...local, clockMinute: 3 }).pillars[2].ganZhi).toBe(early.pillars[2].ganZhi);
    expect(chart({ ...local, clockMinute: 4 }).pillars[2].ganZhi).toBe(late.pillars[2].ganZhi);
  });

  it('时辰不详时，占位时柱不参与曲线合冲计数', () => {
    const { luck } = chart({ unknownTime: true, longitude: 105 });
    expect(luck.relations.flatMap(r => r.participants).some(p => p.startsWith('时柱'))).toBe(false);
    const point = luck.luckCurve.find(row => row.year === 2020);
    expect(point?.drivers.join('')).toContain('形成2项');
  });

  it('五行强弱标记与25%显示阈值一致，原始权重优先于舍入名次', () => {
    const january = chart({ year: 2024, month: 1, day: 3 });
    expect(january.elements.find(item => item.name === '火')).toMatchObject({ percent: 25, tone: 'strong' });
    expect(chart({ year: 2024, month: 5, day: 8 }).dominantElement).toBe('土');
  });
});
