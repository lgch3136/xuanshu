import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import * as validation from '@/lib/shared/birth-form-validation';
import { generateChart } from '@/lib/ziwei/algorithm';
import * as share from '@/lib/ziwei/share';
import type { ZiweiReadingContext } from '@/components/TimeNav';

const link = { y: '2004', m: '2', d: '29', h: '0', mi: '0', g: 'f' };
const form = { ...share.searchParamsToForm(new URLSearchParams(link))! } as import('@/components/BirthForm').BirthFormState;
const info = share.formToBirthInfo(form);
const chart = generateChart(info);
const reference = {
  id: 'synthetic', revision: 3, gender: 'female', name: '',
  birth: { precision: 'minute', place: { label: '', longitude: 120 }, recordedUtcOffsetMinutes: 480 },
};
const context: ZiweiReadingContext = {
  view: 'hecan', activeScope: 'liuyue', selectedDaXianIndex: 2, liunianYear: 2030,
  targetMonth: 2, targetDay: 2, targetHour: 23, targetMinute: 59, label: '流月合参',
};

// 项目用 Next 编译 JSX。首帧走真实 React SSR，客户端只模拟本页的 hooks 和子组件边界。
const file = new URL('../components/ChartPageClient.tsx', import.meta.url);
const compiled = ts.transpileModule(readFileSync(file, 'utf8'), {
  fileName: file.pathname,
  compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
type Board = React.ComponentProps<typeof import('@/components/ChartBoard').default>;
type Insight = React.ComponentProps<typeof import('@/components/InsightPanel').default>;
type Form = React.ComponentProps<typeof import('@/components/BirthForm').default>;
type Button = React.ButtonHTMLAttributes<HTMLButtonElement>;

function page(searchParams: Record<string, string | undefined>, server = false) {
  const states: unknown[] = [];
  let cursor = 0;
  let activate!: () => () => void;
  let writes = 0;
  function useState<T>(initial: T | (() => T)) {
    const key = cursor++;
    if (!(key in states)) states[key] = typeof initial === 'function' ? (initial as () => T)() : initial;
    return [states[key], (update: React.SetStateAction<T>) => {
      writes++;
      states[key] = typeof update === 'function' ? (update as (prior: T) => T)(states[key] as T) : update;
    }];
  }
  const hooks = {
    useState, useRef: (current: unknown) => useState({ current })[0],
    useCallback: (callback: unknown) => useState(() => callback)[0],
    useEffect: (effect: typeof activate) => { activate = effect; },
  };
  const save = vi.fn();
  const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
  const replace = vi.fn();
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (value !== undefined) query.set(key, value);
  }
  const location = { search: '?' + query, origin: 'http://localhost', replace };
  const replaceState = vi.fn((_: unknown, _title: string, url: string) => {
    location.search = new URL(url, location.origin).search;
  });
  const focus = vi.fn();
  const textarea = vi.fn();
  const matchMedia = vi.fn(() => ({ matches: true }));
  const window = { location, history: { replaceState }, matchMedia, scrollTo: vi.fn() };
  const document = {
    getElementById: (id: string) => ({ focus: () => focus(id) }),
    querySelector: () => ({ focus: textarea }),
  };
  const children = new Map<string, unknown>();
  const buttons = new Map<string, Button>();
  const stub = (name: string) => ({ default: (props: unknown) => {
    children.set(name, props);
    return name === 'form' ? React.createElement('form') : null;
  } });
  const icon = () => null;
  const modules: Record<string, unknown> = {
    react: server ? React : hooks, 'next/link': { default: 'a' },
    'lucide-react': { FileDown: icon, Pencil: icon, Plus: icon, Share2: icon },
    './WorkspaceHeader': { default: ({ actions }: { actions?: React.ReactNode }) => actions ?? null },
    '@/components/BirthForm': stub('form'), '@/components/ChartBoard': stub('board'),
    '@/components/InsightPanel': stub('insight'), '@/components/PatternsCard': stub('patterns'),
    '@/components/ShareModal': stub('share'), '@/components/ReferenceSourceCard': stub('reference'),
    '@/lib/ziwei/share': share, '@/lib/shared/birth-form-validation': validation,
    '@/lib/ziwei/history': { useHistory: () => ({ history: [], save, remove: vi.fn() }) },
    '@/lib/references': {
      getFamousReference: (id: string, revision?: number) => id === reference.id
        && (revision === undefined || revision === reference.revision) ? reference : undefined,
      canonicalizeFamousReference: () => ({ sourceLocal: { ...info, hour: 0, minute: 0 }, unknownTime: false }),
      famousReferenceToBirthInfo: () => ({ ...info, referenceId: reference.id, referenceRevision: reference.revision }),
    },
  };
  const component = {} as typeof import('@/components/ChartPageClient');
  function createElement(type: React.ElementType, props: Button | null, ...content: React.ReactNode[]) {
    if (type === 'button' && props) buttons.set(props.id ?? props['aria-label'] ?? String(content[0]), props);
    return React.createElement(type, props, ...content);
  }
  runInNewContext(compiled.outputText, {
    React: { ...React, createElement }, exports: component, require: (id: string) => modules[id],
    URLSearchParams, AbortController, Error, SyntaxError, TypeError,
    ...(!server && { window, document, fetch }),
  });
  function render() {
    cursor = 0;
    children.clear();
    buttons.clear();
    return renderToStaticMarkup(React.createElement(component.default, { searchParams }));
  }
  const first = render();
  return {
    first, render, fetch, replace, replaceState, save, matchMedia, focus, textarea, children,
    mount: () => activate(),
    async settle() { await new Promise(resolve => setImmediate(resolve)); return render(); },
    get writes() { return writes; },
    get board() { return children.get('board') as Board; },
    get insight() { return children.get('insight') as Insight; },
    get form() { return children.get('form') as Form; },
    button: (id: string) => buttons.get(id)!,
    click: (id: string) => buttons.get(id)!.onClick!({} as React.MouseEvent<HTMLButtonElement>),
  };
}

describe('直达入口和编辑态', () => {
  it.each([link, { ...link, u: '1', h: '', mi: '' }, { ref: 'synthetic', revision: '3' }])(
    '完整链接服务端首帧和客户端首次渲染都不挂载表单', async params => {
      const server = page(params, true);
      const client = page(params);
      expect(server.first).toBe(client.first);
      expect(server.first).toContain('role="status"');
      expect(server.first).toContain('aria-busy="true"');
      expect(server.first).not.toContain('<form');
      client.fetch.mockResolvedValue(Response.json(chart));
      client.mount();
      expect(client.render()).not.toContain('<form');
      await client.settle();
      expect(client.fetch).toHaveBeenCalledTimes(1);
      expect(client.board.chart).toEqual(chart);
      expect(client.insight.readingState).toBe('loading');
      expect(client.form).toBeUndefined();
      if ('ref' in params) {
        expect(JSON.parse(String(client.fetch.mock.calls[0][1].body))).toMatchObject({ referenceId: 'synthetic', referenceRevision: 3 });
        expect(client.children.has('reference')).toBe(true);
        expect(client.save).not.toHaveBeenCalled();
        expect((client.children.get('share') as { shareUrl: string }).shareUrl).toMatch(/\/chart\?ref=synthetic&revision=3$/);
      } else {
        expect(client.save).toHaveBeenCalledTimes(1);
      }
    },
  );

  it.each([{}, { ...link, d: '30' }, { ...link, mi: '' }, { ...link, intent: 'edit' },
    { ...link, view: 'bazi', intent: 'edit' }, { ref: 'synthetic', intent: 'edit' }])(
    '空白、日期无效、时分不全或主动编辑直接显示表单', params => {
      const client = page(params);
      expect(client.first).toContain('<form');
      client.mount();
      expect(client.fetch).not.toHaveBeenCalled();
      expect(client.replace).not.toHaveBeenCalled();
    },
  );

  it.each([{ ref: 'missing' }, { ref: '' }, { ref: 'synthetic', revision: '2' }, { ref: 'synthetic', revision: '3abc' }])(
    '无效命例不降级为普通生辰，也不跳转八字', params => {
      const client = page({ ...link, ...params, view: 'bazi' });
      client.mount();
      expect(client.first).toContain('role="alert"');
      expect(client.first).toContain('href="/references"');
      expect(client.form.initialData).toBeUndefined();
      expect(client.fetch).not.toHaveBeenCalled();
      expect(client.replace).not.toHaveBeenCalled();
    },
  );

  it('八字完整链接和命例直接转入对应入口，不生成紫微盘', () => {
    for (const params of [link, { ref: 'synthetic' }]) {
      const client = page({ ...params, view: 'bazi' });
      expect(client.first).not.toContain('<form');
      client.mount();
      expect(client.replace).toHaveBeenCalledWith('ref' in params
        ? '/bazi?ref=synthetic&revision=3' : '/bazi?' + share.formToSearchParams(form));
      expect(client.fetch).not.toHaveBeenCalled();
    }
  });

  it('生成失败回到可重试的编辑态，保留原来时分且不写入历史', async () => {
    const client = page(link);
    client.fetch.mockResolvedValueOnce(Response.json({ error: '请核对日期' }, { status: 400 }));
    client.mount();
    expect(await client.settle()).toContain('请核对日期');
    expect(client.form).toMatchObject({ loading: false, initialData: form });
    expect(client.save).not.toHaveBeenCalled();
    client.fetch.mockResolvedValueOnce(Response.json(chart));
    client.form.onSubmit(info, form);
    expect(client.render()).toContain('<form');
    expect(client.form.loading).toBe(true);
    expect(await client.settle()).not.toContain('请核对日期');
    expect(client.board.chart).toEqual(chart);
  });

  it('命例响应不完整时可编辑，切换入口和原样重试只传命例引用', async () => {
    const client = page({ ref: 'synthetic' });
    client.fetch.mockResolvedValueOnce(Response.json({}));
    client.mount();
    expect(await client.settle()).toContain('命盘数据不完整');
    expect(client.form.timeBasisLabel).toBe('出生地民用时间');
    client.click('八字四柱');
    client.render();
    expect(client.replaceState.mock.calls.at(-1)?.[2]).toBe('/chart?ref=synthetic&revision=3&view=bazi&intent=edit');
    client.click('紫微命盘');
    client.render();
    expect(client.replaceState.mock.calls.at(-1)?.[2]).toBe('/chart?ref=synthetic&revision=3&intent=edit');
    client.fetch.mockResolvedValueOnce(Response.json(chart));
    client.form.onSubmit(info, form);
    await client.settle();
    expect(client.replaceState.mock.calls.at(-1)?.[2]).toBe('/chart?ref=synthetic&revision=3');
    expect(client.save).not.toHaveBeenCalled();
    expect(client.children.has('reference')).toBe(true);
  });

  it('请求中卸载或切换入口，旧响应即使完成也不再更新页面', async () => {
    for (const edit of [false, true]) {
      const client = page(edit ? { ...link, intent: 'edit' } : link);
      let resolve!: (value: Response) => void;
      client.fetch.mockReturnValue(new Promise(done => { resolve = done; }));
      const unmount = client.mount();
      if (edit) {
        client.form.onSubmit(info, form);
        client.click('八字四柱');
      } else unmount();
      expect(client.fetch.mock.calls[0][1].signal?.aborted).toBe(true);
      const before = client.writes;
      resolve(Response.json(chart));
      await new Promise(done => setImmediate(done));
      expect(client.writes).toBe(before);
      expect(client.save).not.toHaveBeenCalled();
      expect(client.replaceState).toHaveBeenCalledTimes(edit ? 1 : 0);
    }
  });
});

async function opened() {
  const client = page(link);
  client.fetch.mockResolvedValueOnce(Response.json(chart));
  client.mount();
  await client.settle();
  client.board.onReadingState!('ready');
  client.board.onTimeContextChange!(context);
  client.render();
  return client;
}

describe('解读焦点与工作区切换', () => {
  const palace = chart.palaces.find(p => p.branch === 0)!;
  const star = palace.stars[0];

  it('宫位、星曜、四化互斥；文案刷新不丢选择，切换时刻后不接受旧选中回调', async () => {
    const client = await opened();
    client.board.onPalaceSelect!(palace);
    client.render();
    expect(client.insight.selectedPalace).toBe(palace);
    client.board.onStarSelect!(star, palace);
    expect(client.render()).toContain('解读 · ' + star.name);
    expect(client.insight).toMatchObject({ selectedPalace: null, selectedSiHua: null, selectedStar: { star, palace } });
    client.board.onTimeContextChange!({ ...context, label: '已对齐' });
    client.render();
    expect(client.insight.selectedStar?.palace).toBe(palace);
    const stale = client.board.onStarSelect!;
    client.board.onTimeContextChange!({ ...context, targetMinute: 58 });
    client.render();
    expect(client.insight.selectedStar).toBeNull();
    client.board.onTimeContextChange!({ ...context });
    client.render();
    stale(star, palace);
    client.render();
    expect(client.insight.selectedStar).toBeNull();
    client.board.onSiHuaClick!(star.name, '科', 'mingpan');
    expect(client.render()).toContain('解读 · ' + star.name + '化科');
    expect(client.insight.selectedSiHua?.view).toBe('mingpan');
    client.board.onPalaceSelect!(null);
    client.render();
    expect(client.insight.selectedSiHua).toBeNull();
  });

  it('盘层加载或失败时清空焦点，未就绪时的选择不能传入解读', async () => {
    const client = await opened();
    client.board.onPalaceSelect!(palace);
    client.render();
    client.board.onReadingState!('loading');
    client.render();
    expect(client.insight).toMatchObject({ readingState: 'loading', selectedPalace: null });
    client.board.onReadingState!('error');
    client.render();
    client.board.onStarSelect!(star, palace);
    client.render();
    expect(client.insight).toMatchObject({ readingState: 'error', selectedStar: null });
    client.board.onReadingState!('ready');
    client.render();
    client.board.onPalaceSelect!(palace);
    client.render();
    client.board.onTimeContextChange!({ ...context, activeScope: 'liuri' });
    client.render();
    expect(client.insight.selectedPalace).toBeNull();
  });

  it('手机显式查看解读和键盘切换保留焦点，桌面只聚焦追问框', async () => {
    const client = await opened();
    const toChart = 'chart-mobile-chart-tab';
    const toReading = 'chart-mobile-reading-tab';
    client.board.onStarSelect!(star, palace);
    client.render();
    expect(client.button(toChart)['aria-selected']).toBe(true);
    client.board.onReadSelection!();
    expect(client.render()).toContain('data-mobile-view="reading"');
    expect(client.focus).toHaveBeenLastCalledWith(toReading);
    expect(client.button(toReading).tabIndex).toBe(0);
    expect(client.button(toChart).tabIndex).toBe(-1);
    const preventDefault = vi.fn();
    client.button(toReading).onKeyDown!({ key: 'Home', preventDefault } as unknown as React.KeyboardEvent<HTMLButtonElement>);
    client.render();
    expect(client.focus).toHaveBeenLastCalledWith(toChart);
    expect(preventDefault).toHaveBeenCalled();
    expect(client.insight.selectedStar?.star).toBe(star);
    client.matchMedia.mockReturnValue({ matches: false });
    client.board.onReadSelection!();
    expect(client.textarea).toHaveBeenCalledWith({ preventScroll: true });
    expect(client.render()).toContain('data-mobile-view="chart"');
    client.click('修改生辰');
    client.render();
    expect(client.form.initialData).toEqual(form);
    expect(client.replaceState.mock.calls.at(-1)?.[2]).toContain('intent=edit');
    client.fetch.mockResolvedValueOnce(Response.json(chart));
    client.form.onSubmit(info, form);
    await client.settle();
    expect(client.insight).toMatchObject({ selectedStar: null, readingContext: null, readingState: 'loading' });
  });
});
