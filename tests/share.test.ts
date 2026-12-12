import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import PrivacyPage from '../app/privacy/page';
import type { BirthFormState } from '../components/BirthForm';
import ShareModal from '../components/ShareModal';
import { BaziShareCardCanvas } from '../components/ShareCardCanvas';
import { generateBaziChart } from '../lib/bazi/algorithm';
import { readObservation, writeObservation } from '../lib/bazi/observation';
import { generateChart } from '../lib/ziwei/algorithm';
import {
  applyZiweiTimeParams,
  buildChartShareLink,
  copyChartShareLink,
  formatBirthFormTime,
  formToBirthInfo,
  formToSearchParams,
  searchParamsToForm,
} from '../lib/ziwei/share';
import { isSameHistoryForm } from '../lib/ziwei/history';
import { parseZiweiBirthInfo } from '../lib/ziwei/request';
import { parseBaziBirthInfo } from '../lib/bazi/request';

const BASE_FORM: BirthFormState = {
  name: '测试',
  year: '1990',
  month: '5',
  day: '12',
  clockHour: '9',
  clockMinute: '30',
  timePrecision: 'clock',
  unknownTime: false,
  province: '浙江',
  city: '杭州',
  longitude: 120.2,
  gender: 'male',
};

const ORIGIN = 'https://share.invalid';

describe('分享链接隐私', () => {
  it.each(['g=unknown', 'lo=121.2west', 'lo=181', 'lo=-181', 'lo=NaN', 'lo='])('rejects malformed birth fields: %s', value => {
    expect(searchParamsToForm(new URLSearchParams('y=1990&m=5&d=12&h=10&mi=30&' + value))).toBeNull();
  });

  it('preserves zero longitude without a province and keeps client and server time in sync', () => {
    const form = { ...BASE_FORM, province: '', city: '', longitude: 0 };
    const restored = { ...form, ...searchParamsToForm(formToSearchParams(form)) };
    expect(formToSearchParams(form).get('lo')).toBe('0');
    const info = formToBirthInfo(restored);
    expect(info.longitude).toBe(0);
    expect(parseZiweiBirthInfo(info)).toMatchObject({ birthInfo: {
      hour: info.hour, localMeanSolarHour: info.localMeanSolarHour, localMeanSolarDay: info.localMeanSolarDay,
    } });
  });

  afterEach(() => { vi.unstubAllGlobals(); });

  it.each(['/chart', '/bazi'])('%s 仅在本次明确勾选时带名，不修改原排盘地址', path => {
    const name = '合成甲 & 乙+丙';
    const params = formToSearchParams({ ...BASE_FORM, name, timePrecision: 'shichen' });
    params.append('n', '不应重复');
    params.set('other', name);
    const source = `${path}?${params}#${encodeURIComponent(name)}`;
    const hidden = buildChartShareLink(source, ORIGIN)!;
    expect(hidden).toMatchObject({ name: '', hasName: true, isReference: false });
    const url = new URL(hidden.url);
    expect(url.origin).toBe(ORIGIN);
    expect(url.pathname).toBe(path);
    expect(url.hash).toBe('');
    expect(url.searchParams.has('n')).toBe(false);
    expect(url.searchParams.has('other')).toBe(false);
    expect(searchParamsToForm(url.searchParams)).toEqual({ ...BASE_FORM, name: '', timePrecision: 'shichen' });
    const named = buildChartShareLink(source, ORIGIN, true)!;
    expect(named.name).toBe(name);
    expect(new URL(named.url).searchParams.getAll('n')).toEqual([name]);
    expect(buildChartShareLink(source, ORIGIN)).toEqual(hidden);
    expect(params.get('n')).toBe(name);
  });

  it('保留紫微合参的时间层、零点和大限索引', () => {
    const params = formToSearchParams(BASE_FORM);
    applyZiweiTimeParams(params, {
      view: 'hecan', activeScope: 'liushi', liunianYear: Number(BASE_FORM.year),
      targetMonth: 1, targetDay: 2, targetHour: 0, targetMinute: 0, selectedDaXianIndex: 0, label: '合参',
    });
    const share = buildChartShareLink(`${ORIGIN}/chart?${params}`, ORIGIN)!;
    params.delete('n');
    expect(Object.fromEntries(new URL(share.url).searchParams)).toEqual(Object.fromEntries(params));
  });

  it('保留八字观察时分和主题，时辰不详时不带入残留的出生钟点', () => {
    const params = formToSearchParams({ ...BASE_FORM, unknownTime: true });
    const timing = { year: Number(BASE_FORM.year), month: 1, day: 2, hour: 0, minute: 0 };
    writeObservation(params, timing);
    params.set('insight', 'timing');
    params.set('h', '12');
    params.set('mi', '0');
    const share = buildChartShareLink(`/bazi?${params}`, ORIGIN)!;
    const output = new URL(share.url).searchParams;
    expect(readObservation(output, { ...timing, month: 3, day: 4, hour: 5, minute: 6 })).toEqual(timing);
    expect(Object.fromEntries(output)).toMatchObject({ insight: 'timing', u: '1', th: '0', tmi: '0' });
    expect(searchParamsToForm(output)).toMatchObject({ unknownTime: true, clockHour: '', clockMinute: '', name: '' });
  });

  it.each(['/chart', '/bazi'])('%s 公开命例不混入个人表单，保留引用版本和观察层', path => {
    const params = formToSearchParams(BASE_FORM);
    const reference = { ref: 'synthetic', revision: '1', ...(path === '/chart' ? { zv: 'liuri' } : { th: '0' }) };
    Object.entries(reference).forEach(([key, value]) => params.set(key, value));
    const link = buildChartShareLink(`${path}?${params}`, ORIGIN, true)!;
    expect(link).toMatchObject({ hasName: false, name: '', isReference: true });
    expect(Object.fromEntries(new URL(link.url).searchParams)).toEqual(reference);
  });

  it('不以原始链接回退到空链接或异站地址', () => {
    expect(buildChartShareLink('', ORIGIN, true)).toBeNull();
    expect(buildChartShareLink(`https://other.invalid/chart?${formToSearchParams(BASE_FORM)}`, ORIGIN)).toBeNull();
  });

  it('只有剪贴板确认写入后才算成功，缺失或拒绝时返回手动复制状态', async () => {
    const link = buildChartShareLink(`/chart?${formToSearchParams(BASE_FORM)}`, ORIGIN)!;
    vi.stubGlobal('navigator', {});
    expect(await copyChartShareLink(link.url)).toBe(false);
    const writeText = vi.fn().mockRejectedValueOnce(new Error('denied')).mockResolvedValueOnce(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    expect(await copyChartShareLink(link.url)).toBe(false);
    expect(await copyChartShareLink(link.url)).toBe(true);
    expect(writeText).toHaveBeenLastCalledWith(link.url);
    expect(new URL(writeText.mock.calls[1][0]).searchParams.has('n')).toBe(false);
  });
});

describe('分享预览', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const form = { ...BASE_FORM, name: '合成命例甲' };
  const common = { open: true, onClose: () => {} };

  it('隐私说明区分分享窗口、地址栏和本机记录，不承诺完全匿名', () => {
    const html = renderToStaticMarkup(createElement(PrivacyPage));
    expect(html).toContain('分享窗口');
    expect(html).toContain('直接复制地址栏');
    expect(html).toContain('去掉姓名不等于匿名');
    expect(html).toContain('不能撤回已发出的链接或图片');
    expect(html).not.toMatch(/GPT-\d|匿名化访问与性能统计/);
  });

  it('紫微仍显示十二宫和两个分享操作，初始预览不带姓名', () => {
    const chart = generateChart(formToBirthInfo(form));
    vi.stubGlobal('window', { location: { origin: ORIGIN } });
    const html = renderToStaticMarkup(createElement(ShareModal, {
      ...common, chart, shareUrl: `${ORIGIN}/chart?${formToSearchParams(form)}`, highlight: form.name,
      birth: { ...form, hour: form.clockHour, minute: form.clockMinute },
    }));
    expect(html).toContain('紫微斗数');
    expect(html).toContain('本次分享包含姓名');
    expect(html).toContain('链接仍含生辰');
    expect(html).toContain('下载分享图');
    expect(html).toContain('复制命盘链接');
    expect(html).not.toContain(form.name);
    expect(html).not.toContain('checked=""');
  });

  it('八字默认不带姓名，时辰不详不泄露占位时柱；可明确选择带名图片', () => {
    const unknown = { ...form, unknownTime: true };
    const chart = generateBaziChart({ ...formToBirthInfo(unknown), targetHour: 0, targetMinute: 0 });
    vi.stubGlobal('window', { location: { origin: ORIGIN } });
    const shareUrl = `/bazi?${formToSearchParams(unknown)}`;
    const html = renderToStaticMarkup(createElement(ShareModal, {
      ...common, chart, shareUrl, mode: 'bazi', form: unknown,
    }));
    expect(html).toContain('四柱八字');
    expect(html).toContain('时辰不详');
    expect(html).toContain('待确认');
    expect(html).toContain('观察时刻');
    expect(html).not.toContain(form.name);
    expect(html).not.toContain('链接已复制');
    const link = buildChartShareLink(shareUrl, ORIGIN, true)!;
    const named = renderToStaticMarkup(createElement(BaziShareCardCanvas, {
      chart, name: link.name, birth: { ...unknown, hour: '', minute: '' },
    }));
    expect(named).toContain(form.name);
    expect(named).not.toContain('12:00');
  });
});

describe('birth time precision', () => {
  it.each(['clock', 'shichen', 'unknown'] as const)('preserves %s birth data through the shared two-chart URL', precision => {
    const form: BirthFormState = {
      ...BASE_FORM, year: '1988', month: '2', day: '15',
      clockHour: '0', clockMinute: '5', province: '四川', city: '成都', longitude: 104.07,
      unknownTime: precision === 'unknown', timePrecision: precision === 'shichen' ? 'shichen' : 'clock',
    };
    const restored: BirthFormState = { ...BASE_FORM, ...searchParamsToForm(formToSearchParams(form)) };
    const before = parseZiweiBirthInfo(formToBirthInfo(form));
    const after = parseZiweiBirthInfo(formToBirthInfo(restored));
    expect(after).toEqual(before);
    const bazi = parseBaziBirthInfo(formToBirthInfo(restored));
    if ('error' in before || 'error' in bazi) throw new Error('Valid shared birth data was rejected');
    expect(bazi.birthInfo).toMatchObject(before.birthInfo);
    expect(bazi.birthInfo.sourceTimePrecision).toBe(precision === 'clock' ? 'minute' : precision);
  });

  it('does not invent 08:00 when a shared link has no time', () => {
    const parsed = searchParamsToForm(new URLSearchParams('y=1990&m=5&d=12&g=m'));

    expect(parsed?.clockHour).toBe('');
    expect(parsed?.clockMinute).toBe('');
  });

  it('round-trips a shichen-only selection without presenting synthetic clock precision', () => {
    const form: BirthFormState = {
      ...BASE_FORM,
      clockHour: '2',
      clockMinute: '0',
      timePrecision: 'shichen',
      province: '',
      city: '',
      longitude: 120,
    };
    const params = formToSearchParams(form);
    const parsed = searchParamsToForm(params);

    expect(params.get('tp')).toBe('s');
    expect(parsed?.timePrecision).toBe('shichen');
    expect(formatBirthFormTime(form)).toBe('丑时');
  });

  it('keeps exact and unknown time labels distinct', () => {
    expect(formatBirthFormTime(BASE_FORM)).toBe('09:30');
    expect(formatBirthFormTime({ ...BASE_FORM, unknownTime: true })).toBe('时辰不详');
  });

  it('preserves civil time and stores longitude correction separately', () => {
    const lateRat = formToBirthInfo({
      ...BASE_FORM,
      year: '1988', month: '2', day: '15',
      clockHour: '23', clockMinute: '30',
      province: '北京', city: '北京', longitude: 116.4,
    });

    expect(lateRat).toMatchObject({
      year: 1988,
      month: 2,
      day: 15,
      clockHour: 23,
      clockMinute: 30,
      hour: 12,
      localMeanSolarYear: 1988,
      localMeanSolarMonth: 2,
      localMeanSolarDay: 15,
      localMeanSolarHour: 23,
      localMeanSolarMinute: 16,
    });
  });

  it('keeps different people, locations and unknown-time charts as separate history entries', () => {
    expect(isSameHistoryForm(BASE_FORM, { ...BASE_FORM })).toBe(true);
    expect(isSameHistoryForm(BASE_FORM, { ...BASE_FORM, name: '另一位' })).toBe(false);
    expect(isSameHistoryForm(BASE_FORM, { ...BASE_FORM, city: '宁波', longitude: 121.55 })).toBe(false);
    expect(isSameHistoryForm(BASE_FORM, { ...BASE_FORM, unknownTime: true })).toBe(false);
  });
});
