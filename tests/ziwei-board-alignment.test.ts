import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as React from 'react';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import { POST as postTransit } from '@/app/api/ziwei/transit/route';
import type { ZiweiReadingContext } from '@/components/TimeNav';
import { generateChart } from '@/lib/ziwei/algorithm';
import * as constants from '@/lib/ziwei/constants';
import * as share from '@/lib/ziwei/share';
import * as sihua from '@/lib/ziwei/sihua';
import * as navigation from '@/lib/ziwei/time-navigation';
import type { BirthInfo, Palace, Star } from '@/lib/ziwei/types';

const birth: BirthInfo = { year: 1987, month: 7, day: 10, hour: 8, gender: 'male' };
type Nav = React.ComponentProps<typeof import('@/components/TimeNav').default>;
type Cell = React.ComponentProps<typeof import('@/components/PalaceCell').default>;

function compile(name: string) {
  const file = new URL(`../components/${name}.tsx`, import.meta.url);
  return ts.transpileModule(readFileSync(file, 'utf8'), {
    fileName: file.pathname,
    compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
}
const navCode = compile('TimeNav');
const boardCode = compile('ChartBoard');

// 只执行盘面本身。保留重渲染间的状态、依赖和清理函数，所有请求直接交给本地路由。
function mount(query: string, info = birth) {
  let chart = generateChart(info);
  const states: unknown[] = [];
  const effects: { deps: unknown[]; cleanup?: () => void }[] = [];
  let index = 0;
  const commits: (() => void)[] = [];
  function useState<T>(initial: T | (() => T)) {
    const key = index++;
    if (!(key in states)) states[key] = typeof initial === 'function' ? (initial as () => T)() : initial;
    return [states[key], (value: React.SetStateAction<T>) => {
      states[key] = typeof value === 'function' ? (value as (prior: T) => T)(states[key] as T) : value;
    }] as const;
  }
  function useEffect(action: () => void | (() => void), deps: unknown[]) {
    const key = index++;
    const previous = effects[key];
    if (previous && deps.every((dep, i) => Object.is(dep, previous.deps[i]))) return;
    commits.push(() => {
      previous?.cleanup?.();
      effects[key] = { deps, cleanup: action() || undefined };
    });
  }
  const navModule = {} as typeof import('@/components/TimeNav');
  const boardModule = {} as typeof import('@/components/ChartBoard');
  const cell = () => null;
  const modules: Record<string, unknown> = {
    'lucide-react': { X: 'svg', ChevronLeft: 'svg', ChevronRight: 'svg' },
    react: { useState, useEffect, useRef: (current: unknown) => useState({ current })[0] },
    '@/lib/ziwei/constants': constants, '@/lib/ziwei/time-navigation': navigation,
    '@/lib/ziwei/share': share, '@/lib/ziwei/sihua': sihua,
    './PalaceCell': { default: cell }, './TimeNav': navModule,
  };
  const location = { pathname: '/chart', search: '?' + query };
  const window = {
    location, matchMedia: () => ({ matches: false }),
    history: { replaceState: (_: unknown, _title: string, url: string) => {
      location.search = new URL(url, 'http://localhost').search;
    } },
  };
  const fetch = vi.fn((url: string, init: RequestInit) => postTransit(new Request('http://localhost' + url, init)));
  const sandbox = { React, window, fetch, AbortController, URLSearchParams, require: (id: string) => modules[id] };
  runInNewContext(navCode, { ...sandbox, exports: navModule });
  runInNewContext(boardCode, { ...sandbox, exports: boardModule });

  const onTimeContextChange = vi.fn<(context: ZiweiReadingContext) => void>();
  const onPalaceSelect = vi.fn<(palace: Palace | null) => void>();
  const onStarSelect = vi.fn<(star: Star, palace: Palace) => void>();
  let nav: Nav;
  const cells = new Map<number, Cell>();
  let text = '';
  function visit(node: React.ReactNode): void {
    if (Array.isArray(node)) return node.forEach(visit);
    if (typeof node === 'string' || typeof node === 'number') text += node;
    if (!React.isValidElement<{ children?: React.ReactNode }>(node)) return;
    if (node.type === navModule.default) nav = node.props as Nav;
    if (node.type === cell) {
      const props = node.props as Cell;
      cells.set(props.palace.branch, props);
    }
    visit(node.props.children);
  }
  function render() {
    index = 0;
    text = '';
    cells.clear();
    visit(boardModule.default({ chart, onTimeContextChange, onPalaceSelect, onStarSelect }));
    commits.splice(0).forEach(commit => commit());
  }
  async function settle() {
    // 首次恢复地址、发起请求、接收图层后各渲染一次。
    for (let i = 0; i < 3; i++) {
      render();
      await new Promise(resolve => setImmediate(resolve));
    }
  }
  return {
    render, settle, fetch, onPalaceSelect, onStarSelect,
    setChart: (next: BirthInfo) => { chart = generateChart(next); },
    get params() { return new URLSearchParams(location.search); },
    get nav() { return nav; },
    get context() { return onTimeContextChange.mock.calls.at(-1)![0]; },
    get text() { return text; },
    cell: (branch: number) => cells.get(branch)!,
  };
}

describe('实际盘面合参与解读', () => {
  it('春节前打开本命盘按当日而不是年度盘选限，单独看无匹配的大限不高亮今天', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2030-02-02T15:59:00Z'));
      const board = mount('');
      await board.settle();
      expect(board.nav.selectedDaXianIndex).toBe(3);
      expect(board.cell(8).palace.isCurrentDaXian).toBe(true);
      board.nav.onTargetMomentChange({ year: 1988, month: 3, day: 1, hour: 12, minute: 0 });
      await board.settle();
      board.nav.onScopeChange('daxian');
      board.nav.onViewChange('daxian');
      await board.settle();
      expect(board.nav.selectedDaXianIndex).toBe(-1);
      expect(board.cell(8).palace.isCurrentDaXian).toBe(false);
      expect(board.nav.chart.palaces.find(p => p.branch === 8)?.isCurrentDaXian).toBe(true);
      expect(board.fetch).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('除夕晚子按观察日选限，旧链接的错误限段不覆盖日期，年度盘另按年号', async () => {
    const board = mount('zv=hecan&zs=liushi&zy=2030&zm=2&zd=2&zh=23&zmi=59&zdx=4');
    await board.settle();
    expect(board.context).toMatchObject({ selectedDaXianIndex: 3, daXianStartAge: 34, daXianEndAge: 43 });
    expect(board.params.get('zdx')).toBe('3');
    expect(board.nav.overlayLayers?.map(l => l.scope)).toEqual(['daxian', 'liunian', 'liuyue', 'liuri', 'liushi']);
    expect(board.nav.overlayLayers?.[1]).toMatchObject({ nominalAge: 43, targetHour: 23, targetMinute: 59 });
    expect(board.nav.overlayLayers?.[4]).toMatchObject({ solarDate: '2030-02-02', dayAnchorDate: '2030-02-03' });
    expect(board.text).toContain('6层宫位与四化已对齐');
    board.nav.onScopeChange('liunian');
    await board.settle();
    expect(board.nav.selectedDaXianIndex).toBe(4);
    expect(board.nav.overlayLayers?.[1]).toMatchObject({ key: 'liunian:2030', nominalAge: 44 });
    expect(board.params.has('zh')).toBe(false);
    board.nav.onScopeChange('liuyue');
    await board.settle();
    expect(board.nav.selectedDaXianIndex).toBe(3);
    board.nav.onTargetMomentChange({ year: 2030, month: 2, day: 3, hour: 0, minute: 0 });
    await board.settle();
    expect(board.context).toMatchObject({ selectedDaXianIndex: 4, targetHour: 0, targetMinute: 0 });
    expect(board.nav.overlayLayers?.[1]).toMatchObject({ nominalAge: 44, targetHour: 0, targetMinute: 0 });
    expect(board.params.get('zh')).toBe('0');
    expect(board.params.get('zmi')).toBe('0');
  });

  it('流时退至流月只读实际参与层；空宫借对宫名跟随当前层', async () => {
    const board = mount('zv=hecan&zs=liushi&zy=2026&zm=8&zd=13&zh=9&zmi=30');
    await board.settle();
    expect(board.cell(0).transitPalace?.name).toBe('官禄');
    board.cell(7).onClick!();
    expect(board.onPalaceSelect).toHaveBeenLastCalledWith(expect.objectContaining({
      originName: '财帛', name: '兄弟', borrowedFromName: '仆役', borrowedStars: ['太阳', '太阴'],
    }));
    board.nav.onScopeChange('liuyue');
    expect(board.onPalaceSelect).toHaveBeenLastCalledWith(null);
    await board.settle();
    expect(board.fetch).toHaveBeenCalledTimes(5);
    expect(board.cell(0).combinedLayers?.map(l => l.palaceName)).toEqual(['父母', '官禄', '迁移', '子女']);
    board.cell(0).onClick!();
    const palace = board.onPalaceSelect.mock.calls.at(-1)![0]!;
    expect(palace).toMatchObject({ name: '子女', liuyueName: '子女', liunianName: '迁移', daxianName: '官禄' });
    expect(palace.liuriName).toBeUndefined();
    expect(palace.liushiName).toBeUndefined();
    expect(palace.transitLabel).toContain('09:30');
    expect(palace.transitLabel).not.toMatch(/流时|流日/);
    board.cell(0).onStarClick!(palace.stars[0]);
    expect(board.onStarSelect).toHaveBeenLastCalledWith(palace.stars[0], palace);
    board.render();
    expect([0, 4, 6, 8].map(b => board.cell(b).isSanFang)).toEqual([false, true, true, true]);
    board.nav.onViewChange('liuyue');
    await board.settle();
    board.cell(7).onClick!();
    const single = board.onPalaceSelect.mock.calls.at(-1)![0]!;
    expect(single).toMatchObject({ name: '官禄', borrowedFromName: '夫妻', viewScope: 'liuyue' });
    expect(single.stars).toEqual(board.cell(7).palace.stars);
    expect(single.daxianName).toBeUndefined();
    expect(board.context.daXianStartAge).toBeUndefined();
  });

  it('已选大限后回到未入限日期，不保留旧限或虚报层数；单看空限不发请求', async () => {
    const board = mount('zv=hecan&zs=liuyue&zy=2026&zm=5&zd=1&zh=8&zmi=0');
    await board.settle();
    board.fetch.mockClear();
    board.nav.onTargetMomentChange({ year: 1988, month: 5, day: 1, hour: 8, minute: 0 });
    await board.settle();
    expect(board.fetch).toHaveBeenCalledTimes(2);
    expect(board.context.selectedDaXianIndex).toBe(-1);
    expect(board.context.daXianEndAge).toBeUndefined();
    expect(board.params.has('zdx')).toBe(false);
    expect(board.cell(3).combinedLayers?.map(l => l.scope)).toEqual(['origin', 'liunian', 'liuyue']);
    expect(board.cell(3).secondaryOverlayStarSiHua).toBeUndefined();
    expect(board.text).toContain('3层宫位与四化已对齐');
    expect(board.text).not.toContain('限四化');
    board.cell(3).onClick!();
    const selected = board.onPalaceSelect.mock.calls.at(-1)![0]!;
    expect(selected.daxianName).toBeUndefined();
    expect(selected.stars.some(s => s.scope === 'daxian')).toBe(false);
    board.nav.onScopeChange('daxian');
    await board.settle();
    expect(board.text).toContain('观察时刻无对应大限');
    expect(board.text).not.toContain('正在准备');
    expect(board.fetch).toHaveBeenCalledTimes(2);
    board.cell(3).onClick!();
    expect(board.onPalaceSelect).toHaveBeenLastCalledWith(null);
    const restored = mount(board.params.toString());
    await restored.settle();
    expect(restored.nav.selectedDaXianIndex).toBe(-1);
    expect(restored.fetch).not.toHaveBeenCalled();
    restored.nav.onDaXianChange(0);
    await restored.settle();
    expect(restored.context.label.match(/岁大限/g)).toHaveLength(1);
    expect(restored.params.get('zdx')).toBe('0');
  });

  it('流月链接保留时分和外部参数，闰月十五晚子与十六早子四化、命宫同步', async () => {
    const board = mount('zv=liuyue&zy=2025&zm=8&zd=8&zh=23&zmi=59');
    await board.settle();
    expect(board.cell(1).isTransitMing).toBe(true);
    expect(board.cell(1).overlayStarSiHua?.破军).toBe('禄');
    const params = new URLSearchParams('ref=synthetic&zh=1&zmi=3');
    share.applyZiweiTimeParams(params, board.context);
    expect(params.get('ref')).toBe('synthetic');
    const reopened = mount(params.toString());
    await reopened.settle();
    expect(reopened.context).toEqual(board.context);
    expect(reopened.nav.targetMoment).toEqual({ year: 2025, month: 8, day: 8, hour: 23, minute: 59 });
    reopened.nav.onTargetMomentChange({ year: 2025, month: 8, day: 9, hour: 0, minute: 0 });
    await reopened.settle();
    expect(reopened.cell(2).isTransitMing).toBe(true);
    expect(reopened.cell(2).overlayStarSiHua?.廉贞).toBe('禄');
    expect(reopened.context.label).toContain('00:00');
    share.applyZiweiTimeParams(params, null);
    expect(params.toString()).toBe('ref=synthetic');
    const legacy = mount('zv=liuyue&zy=2025&zm=8&zd=8');
    await legacy.settle();
    expect(legacy.nav.targetMoment).toMatchObject({ hour: 12, minute: 0 });
  });

  it('春节前出生按农历出生年定位；手选大限跨过春节，保留时分', async () => {
    const board = mount('zv=hecan&zs=liunian&zy=2017&zdx=2', { ...birth, month: 1, day: 1 });
    await board.settle();
    expect(board.context).toMatchObject({ selectedDaXianIndex: 3, daXianStartAge: 32 });
    board.nav.onDaXianChange(2);
    await board.settle();
    expect(board.context).toMatchObject({ liunianYear: 2016, selectedDaXianIndex: 2 });
    board.nav.onScopeChange('liuri');
    board.nav.onTargetMomentChange({ year: 2017, month: 1, day: 1, hour: 6, minute: 5 });
    await board.settle();
    expect(board.nav.selectedDaXianIndex).toBe(2);
    board.nav.onDaXianChange(3);
    await board.settle();
    expect(board.nav.targetMoment).toEqual({ year: 2017, month: 1, day: 28, hour: 6, minute: 5 });
    expect(board.nav.overlayLayers?.[1].nominalAge).toBe(32);
  });

  it('手选超出流年范围的大限仍能单独排布，不拼接 2100 年流年', async () => {
    const board = mount('zv=hecan&zs=liuyue&zy=2026&zm=1&zd=1&zh=10&zmi=0',
      { year: 2001, month: 6, day: 3, hour: 3, gender: 'male' });
    await board.settle();
    board.nav.onDaXianChange(11);
    await board.settle();
    expect(board.context).toMatchObject({ activeScope: 'daxian', selectedDaXianIndex: 11, daXianStartAge: 113 });
    expect(board.params.has('zy')).toBe(false);
    expect(board.nav.overlayLayers?.map(l => l.key)).toEqual(['daxian:113-122']);
    expect(board.context.label).toContain('2113–2122');
  });

  it('切盘后拒绝同一缓存键的旧响应；未就绪时不发送本命宫代替流月宫', async () => {
    const board = mount('zv=liuyue&zy=2025&zm=8&zd=8&zh=23&zmi=59');
    let complete!: () => void;
    board.fetch.mockImplementationOnce((url, init) => new Promise(resolve => {
      const response = postTransit(new Request('http://localhost' + url, init));
      complete = () => resolve(response);
    }));
    board.render();
    board.render();
    board.cell(1).onClick!();
    expect(board.onPalaceSelect).not.toHaveBeenCalled();
    board.setChart({ ...birth, hour: 4 });
    await board.settle();
    expect(board.fetch.mock.calls[0][1].signal?.aborted).toBe(true);
    const next = board.nav.overlayLayers?.[0];
    expect(next).toBeDefined();
    expect(next?.palaceBranch).not.toBe(1);
    complete();
    await board.settle();
    expect(board.nav.overlayLayers?.[0]).toEqual(next);
  });
});
