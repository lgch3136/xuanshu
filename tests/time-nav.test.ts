import TimeNav from '@/components/TimeNav';
import { describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { generateChart } from '@/lib/ziwei/algorithm';
import {
  generateDaXianTransitLayer,
  generateLiunianTransitLayer,
  generateLiuriTransitLayer,
  generateLiushiTransitLayer,
  generateLiuyueTransitLayer,
} from '@/lib/ziwei/transit';
import {
  getDaXianYearRange,
  getZiweiTargetHourIndex,
  getNominalAge,
  normalizeLiunianYear,
  normalizeZiweiTargetMoment,
} from '@/lib/ziwei/time-navigation';

describe('流年输入', () => {
  it('保留有效年份', () => {
    expect(normalizeLiunianYear('2027')).toBe(2027);
  });

  it('限制超出支持范围的年份', () => {
    expect(normalizeLiunianYear('1899')).toBe(1900);
    expect(normalizeLiunianYear(2101)).toBe(2100);
  });

  it('空输入回到北京当前年份', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2029-12-31T16:00:00Z'));
      expect(normalizeLiunianYear('')).toBe(2030);
    } finally {
      vi.useRealTimers();
    }
  });

  it('按农历年号计算虚岁', () => {
    expect(getNominalAge(1987, 2026)).toBe(40);
  });

  it('将大限虚岁换算为对应农历年号区间', () => {
    expect(getDaXianYearRange(1987, 34, 43)).toEqual([2020, 2029]);
  });

  it('规范化观察时刻并按月份限制日期', () => {
    expect(normalizeZiweiTargetMoment(
      { year: 2026, month: 2, day: 31, hour: 25, minute: -2 },
      { year: 2026, month: 8, day: 13, hour: 9, minute: 30 },
    )).toEqual({ year: 2026, month: 2, day: 28, hour: 23, minute: 0 });
  });

  it('把民用钟点换算为早晚子时兼容的时辰索引', () => {
    expect(getZiweiTargetHourIndex(0)).toBe(0);
    expect(getZiweiTargetHourIndex(9)).toBe(5);
    expect(getZiweiTargetHourIndex(23)).toBe(12);
  });
});

describe('合参导航', () => {
  const birth = { year: 1987, month: 7, day: 10, hour: 8, gender: 'male' as const };
  const chart = generateChart(birth);
  const targetMoment = { year: 2030, month: 2, day: 2, hour: 9, minute: 30 };
  const layers = [
    generateDaXianTransitLayer(birth, 34),
    generateLiunianTransitLayer(birth, targetMoment),
    generateLiuyueTransitLayer(birth, targetMoment),
    generateLiuriTransitLayer(birth, targetMoment),
    generateLiushiTransitLayer(birth, targetMoment),
  ];
  const render = (activeScope: 'liuyue' | 'liushi', selectedDaXianIndex: number, overlayLayers = layers) =>
    renderToStaticMarkup(React.createElement(TimeNav, {
      chart, view: 'hecan', activeScope, targetMoment, selectedDaXianIndex, overlayLayers,
      onViewChange() {}, onScopeChange() {}, onTargetMomentChange() {}, onDaXianChange() {},
    }));

  it('从细运回到本命，仍能直接输入流年和选择大限', () => {
    const html = renderToStaticMarkup(React.createElement(TimeNav, {
      chart, view: 'mingpan', activeScope: 'liushi', targetMoment, selectedDaXianIndex: 3,
      onViewChange() {}, onScopeChange() {}, onTargetMomentChange() {}, onDaXianChange() {},
    }));
    expect(html).toContain('aria-label="流年年份"');
    expect(html).toContain('aria-label="选择大限"');
    expect(html).not.toContain('type="date"');
  });

  it('逐层呈现四化，退回流月不带入缓存的日、时，春节前不显示下一年四化', () => {
    const full = render('liushi', 3);
    for (const layer of layers) expect(full).toContain(`data-scope="${layer.scope}"`);
    expect(full).toContain('流年 · 己干四化');
    expect(full).not.toContain('与所选大限不符');
    const month = render('liuyue', 3);
    expect(month).toContain('data-scope="liuyue"');
    expect(month).not.toContain('data-scope="liuri"');
    expect(month).not.toContain('data-scope="liushi"');
    expect(render('liuyue', 3, [layers[0]])).not.toContain('流年 · 庚干四化');
  });

  it('发现虚岁和限段冲突时显示提示，无大限时不回填当前大限', () => {
    expect(render('liushi', 4, [generateDaXianTransitLayer(birth, 44), ...layers.slice(1)]))
      .toContain('观察时刻虚岁43，与所选大限不符');
    const none = render('liuyue', -1, [layers[2]]);
    expect(none).toContain('无对应大限');
    expect(none).not.toContain('data-scope="daxian"');
  });
});
