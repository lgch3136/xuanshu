import { describe, expect, it, vi } from 'vitest';
import { POST as postTransit } from '@/app/api/ziwei/transit/route';
import { generateChart } from '@/lib/ziwei/algorithm';
import { parseZiweiBirthInfo } from '@/lib/ziwei/request';
import { getDaXianIndexForTarget, getZiweiBirthMoment } from '@/lib/ziwei/time-navigation';
import {
  generateDaXianTransitLayer,
  generateLiunianTransitLayer,
  generateLiuriTransitLayer,
  generateLiushiTransitLayer,
  generateLiuyueTransitLayer,
  generateZiweiTransitLayer,
} from '@/lib/ziwei/transit';
import type { BirthInfo } from '@/lib/ziwei/types';

const birth: BirthInfo = { year: 1987, month: 7, day: 10, hour: 8, gender: 'male' };
const eve = { year: 2030, month: 2, day: 2, hour: 23, minute: 59 };
const newYear = { ...eve, day: 3, hour: 0, minute: 0 };

describe('北京时间、春节与大限边界', () => {
  it('换限在北京时间正月初一，精确日期和年度盘分别定位', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2030-02-02T15:59:00Z'));
      const before = generateChart(birth);
      vi.setSystemTime(new Date('2030-02-02T16:00:00Z'));
      const after = generateChart(birth);
      expect(before).toMatchObject({ currentAge: 43, currentDaXianIndex: 3 });
      expect(after).toMatchObject({ currentAge: 44, currentDaXianIndex: 4 });
      expect(before.palaces.filter(p => p.isCurrentDaXian).map(p => p.branch)).toEqual([8]);
      expect(after.palaces.filter(p => p.isCurrentDaXian).map(p => p.branch)).toEqual([7]);
      expect(getDaXianIndexForTarget(before, eve)).toBe(3);
      expect(getDaXianIndexForTarget(before, newYear)).toBe(4);
      expect(getDaXianIndexForTarget(before, 2030)).toBe(4);
      expect(getDaXianIndexForTarget(before, 1988)).toBe(-1);
      expect(getDaXianIndexForTarget(before, { ...eve, year: 1988 })).toBe(-1);
      expect(getDaXianIndexForTarget(before, { ...eve, day: 30 })).toBe(-1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('春节前出生者以农历出生年起限，十二段日期相邻且不重叠', () => {
    const info = { ...birth, month: 1, day: 1 };
    const chart = generateChart(info);
    expect(chart.lunarInfo.lunarYear).toBe(1986);
    const dx = generateDaXianTransitLayer(info, 32, 41);
    expect(dx.label).toContain('2017–2026年');
    expect(dx).toMatchObject({
      startDate: '2017-01-28', endDate: '2027-02-05', heavenlyStem: '丙', earthlyBranch: '申',
    });
    expect(chart.daXians[3]).toMatchObject({ startDate: dx.startDate, endDate: dx.endDate, palaceBranch: dx.palaceBranch });
    expect(getDaXianIndexForTarget(chart, 2017)).toBe(3);
    expect(generateLiunianTransitLayer(info, 2017).nominalAge).toBe(32);
    expect(chart.daXians).toHaveLength(12);
    for (const [index, period] of chart.daXians.entries()) {
      if (index) expect(Date.parse(period.startDate!) - Date.parse(chart.daXians[index - 1].endDate!)).toBe(86_400_000);
    }
  });

  it('经度跨年只影响本命日期，出生瞬间仍按民用时刻校验', () => {
    const parsed = parseZiweiBirthInfo({ ...birth, month: 1, day: 1, clockHour: 0, clockMinute: 5, longitude: 104.1 });
    if ('error' in parsed) throw new Error(parsed.error);
    const info = parsed.birthInfo;
    expect(info).toMatchObject({ localMeanSolarYear: 1986, localMeanSolarMonth: 12, localMeanSolarDay: 31, hour: 12 });
    const first = getZiweiBirthMoment(info);
    expect(first).toEqual({ year: 1987, month: 1, day: 1, hour: 0, minute: 5 });
    expect(generateLiunianTransitLayer(info, first).nominalAge).toBe(1);
    expect(() => generateLiuriTransitLayer(info, { ...first, minute: 4 })).toThrow(RangeError);
    const chart = generateChart(info);
    expect(generateDaXianTransitLayer(info, chart.daXians[0].startAge).startDate).toBe(chart.daXians[0].startDate);
  });

  it('精确流年和细运拒绝同年出生日前的日期，按年查询仍兼容', () => {
    const early = { year: 1987, month: 1, day: 2, hour: 9, minute: 30 };
    for (const layer of [generateLiunianTransitLayer, generateLiuyueTransitLayer, generateLiuriTransitLayer, generateLiushiTransitLayer]) {
      expect(() => layer(birth, early)).toThrow(RangeError);
    }
    expect(generateLiunianTransitLayer(birth, 1987).nominalAge).toBe(1);
    expect(() => generateZiweiTransitLayer(birth, {
      scope: 'liunian', targetYear: 2030, targetMonth: 2, targetDay: 2,
    })).toThrow(RangeError);
  });

  it('精确观察时刻早于出生时，路由返回明确的 400 而非虚岁零岁', async () => {
    const response = await postTransit(new Request('http://localhost/api/ziwei/transit', {
      method: 'POST',
      body: JSON.stringify({
        ...birth, scope: 'liunian', targetYear: 1987, targetMonth: 1, targetDay: 2, targetHour: 9, targetMinute: 30,
      }),
    }));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: '流年观察时刻不能早于出生时刻' });
  });

  it('平太阳时已过春节但北京仍是除夕时，出生瞬间不出现虚岁零岁', () => {
    const parsed = parseZiweiBirthInfo({
      ...birth, year: 2026, month: 2, day: 16, clockHour: 23, clockMinute: 59, longitude: 121.5,
    });
    if ('error' in parsed) throw new Error(parsed.error);
    const info = parsed.birthInfo;
    const t = getZiweiBirthMoment(info);
    expect(info).toMatchObject({ localMeanSolarDay: 17, localMeanSolarHour: 0, localMeanSolarMinute: 5 });
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-02-16T15:59:00Z'));
      expect(generateChart(info).currentAge).toBe(1);
      for (const layer of [generateLiunianTransitLayer, generateLiuyueTransitLayer, generateLiuriTransitLayer, generateLiushiTransitLayer]) {
        expect(layer(info, t).nominalAge).toBe(1);
        expect(() => layer(info, { ...t, minute: 58 })).toThrow(RangeError);
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it('跨时区跨年按北京出生瞬间校验，时辰占位不当作精确分钟', () => {
    const info = { ...birth, month: 12, day: 31, clockHour: 18, clockMinute: 15, utcOffsetMinutes: -300 };
    const first = { year: 1988, month: 1, day: 1, hour: 7, minute: 15 };
    expect(getZiweiBirthMoment(info)).toEqual(first);
    expect(() => generateLiunianTransitLayer(info, { ...first, minute: 14 })).toThrow(RangeError);
    expect(generateLiunianTransitLayer(info, first).nominalAge).toBe(1);
    expect(generateLiunianTransitLayer(info, 1987).nominalAge).toBe(1);
    expect(getZiweiBirthMoment({ ...info, utcOffsetMinutes: 480, sourceTimePrecision: 'shichen' }))
      .toMatchObject({ year: 1987, month: 12, day: 31, hour: 0, minute: 0 });
  });
});

describe('闰月分月与晚子时', () => {
  it.each([
    [2025, 8, 22, 29],
    [2017, 8, 21, 30],
  ])('闰月末日 %i-%i-%i 晚子衔接正月序初一，不多进一日', (year, month, day, lunarDay) => {
    const late = { ...birth, year, month, day, hour: 12 };
    const chart = generateChart(late);
    const next = generateChart({ ...late, day: day + 1, hour: 0 });
    expect(chart.lunarInfo).toMatchObject({ isLeapMonth: true, lunarDay });
    expect(next.lunarInfo).toMatchObject({ isLeapMonth: false, lunarDay: 1 });
    expect(chart.palaces).toEqual(next.palaces);
  });

  it('闰六月十六晚子不回退到六月安命，且保留原生日、只进日一次', () => {
    const late = { ...birth, year: 2025, month: 8, day: 9, hour: 12 };
    const chart = generateChart(late);
    expect(chart.lunarInfo).toMatchObject({ lunarMonth: 6, lunarDay: 16, isLeapMonth: true });
    expect(chart.birthInfo.hour).toBe(12);
    expect(chart).toMatchObject({ mingGongBranch: 8, shenGongBranch: 8, wuxingJuName: '水二局', ziweiPos: 9 });
    expect(chart.palaces.find(p => p.stars.some(s => s.name === '左辅'))?.branch).toBe(10);
    expect(chart.palaces).toEqual(generateChart({ ...late, day: 10, hour: 0 }).palaces);
    expect(generateChart({ ...late, day: 8 }).mingGongBranch).toBe(7);
    const dx = generateDaXianTransitLayer(late, 2, 11);
    expect(dx.palaceBranch).toBe(chart.mingGongBranch);
    expect(generateLiuyueTransitLayer(late, newYear).palaces).toEqual(
      generateLiuyueTransitLayer({ ...late, day: 10, hour: 0 }, newYear).palaces,
    );
  });

  it('闰月十五与十六的月宫、月干和四化同步切换', () => {
    const t = { year: 2025, month: 8, day: 8, hour: 23, minute: 59 };
    expect(generateLiuyueTransitLayer(birth, t)).toMatchObject({
      heavenlyStem: '癸', earthlyBranch: '未', palaceBranch: 1, siHua: { 破军: '禄' },
    });
    expect(generateLiuyueTransitLayer(birth, { ...t, day: 9, hour: 0, minute: 0 })).toMatchObject({
      heavenlyStem: '甲', earthlyBranch: '申', palaceBranch: 2, siHua: { 廉贞: '禄' },
    });
  });

  it('流月、流日、流时的时辰标签都取时支', () => {
    const target = { year: 2026, month: 8, day: 13, hour: 9, minute: 30 };
    const layers = [generateLiuyueTransitLayer, generateLiuriTransitLayer, generateLiushiTransitLayer]
      .map(layer => layer(birth, target));
    expect(layers.map(layer => layer.earthlyBranch)).toEqual(['申', '未', '巳']);
    expect(new Set(layers.map(layer => layer.timeLabel))).toEqual(new Set(['09:30 · 巳时']));
  });

  it.each([generateLiuriTransitLayer, generateLiushiTransitLayer])('除夕晚子与初一早子同日时宫，但不提前改虚岁或观察日期', layer => {
    const late = layer(birth, eve);
    const early = layer(birth, newYear);
    expect(late).toMatchObject({
      solarDate: '2030-02-02', dayAnchorDate: '2030-02-03', nominalAge: 43,
      timeLabel: '23:59 · 子时', palaceBranch: early.palaceBranch,
      heavenlyStem: early.heavenlyStem, earthlyBranch: early.earthlyBranch, siHua: early.siHua,
    });
    expect(late.palaces).toEqual(early.palaces);
    expect(early.nominalAge).toBe(44);
    expect(early.dayAnchorDate).toBeUndefined();
  });

  it('支持区间末日晚子允许内部跨年起算，不放开外部年份限制', () => {
    const last = { year: 2100, month: 12, day: 31, hour: 23, minute: 59 };
    const layer = generateLiushiTransitLayer(birth, last);
    expect(layer).toMatchObject({
      solarDate: '2100-12-31', dayAnchorDate: '2101-01-01', key: 'liushi:2100-12-31:23:59',
    });
    expect(layer.palaces).toHaveLength(12);
    expect(() => generateLiushiTransitLayer(birth, { ...last, year: 2101, month: 1, day: 1, hour: 0 })).toThrow(RangeError);
  });
});
