import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BirthFormState } from '@/components/BirthForm';
import { isSameHistoryForm, parseHistory, useHistory } from '@/lib/ziwei/history';
import { isSameBaziForm, parseBaziHistory, useBaziHistory } from '@/lib/bazi/history';
import { getBirthHistorySnapshot as snapshot, subscribeBirthHistory } from '@/lib/shared/birth-history-storage';

const form: BirthFormState = {
  name: '测试', year: '1990', month: '5', day: '18',
  clockHour: '16', clockMinute: '5', unknownTime: false,
  province: '浙江', city: '杭州', longitude: 120.2, gender: 'male',
};
const entry = { id: 'first', label: '有效命例', form, savedAt: 100, targetYear: 2026, targetMonth: 5 };
const paddedForm = { ...form, year: '01990', month: '05', day: '018', clockHour: '016', clockMinute: '05' };

describe.each([
  ['ziwei', parseHistory, isSameHistoryForm],
  ['bazi', parseBaziHistory, isSameBaziForm],
] as const)('%s stored birth history', (_name, parse, same) => {
  it.each([null, '', '{', 'null', '{}', '1', '"text"'])('always returns an array for damaged storage: %j', raw => {
    expect(parse(raw)).toEqual([]);
  });

  it('isolates malformed entries while preserving every distinct valid record', () => {
    const second = { ...entry, id: 'second', savedAt: 200, form: { ...form, name: '另一个人' } };
    const raw = JSON.stringify([
      entry, null, 0, {}, { ...entry, form: null },
      { ...entry, form: { ...form, year: 'invalid' } },
      { ...entry, form: { ...form, month: '2', day: '30' } },
      { ...entry, form: { ...form, clockHour: '24' } },
      { ...entry, form: { ...form, name: {} } },
      second,
    ]);
    const result = parse(raw);
    expect(result.map(item => item.id)).toEqual(['second', 'first']);
    expect(result.every(item => typeof item.form.name === 'string')).toBe(true);
  });

  it('normalizes numeric strings and keeps the newest copy of an equivalent chart', () => {
    const duplicate = { ...entry, id: 'latest', savedAt: 200, form: paddedForm };
    expect(same(form, paddedForm)).toBe(true);
    const result = parse(JSON.stringify([entry, duplicate]));
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('latest');
    expect(result[0].form).toMatchObject({ year: '1990', month: '5', day: '18', clockHour: '16', clockMinute: '5' });
  });

  it('retains different identities, places, precision and actual minutes', () => {
    const variants = [
      form,
      { ...form, name: '另一个人' },
      { ...form, city: '宁波', longitude: 121.55 },
      { ...form, clockMinute: '6' },
      { ...form, timePrecision: 'shichen' as const },
      { ...form, unknownTime: true },
    ].map((value, index) => ({ ...entry, id: `entry-${index}`, form: value }));
    expect(parse(JSON.stringify(variants))).toHaveLength(variants.length);
  });

  it('does not discard old valid records merely because storage exceeds the save limit', () => {
    const entries = Array.from({ length: 12 }, (_, index) => ({
      ...entry, id: String(index), form: { ...form, name: `命例${index}` },
    }));
    expect(parse(JSON.stringify(entries))).toHaveLength(12);
  });

  it('does not merge different times or reinterpret junk as a numeric string', () => {
    expect(same(form, { ...form, clockMinute: '05x' })).toBe(false);
    expect(same(form, { ...form, clockMinute: '' })).toBe(false);
    expect(same(form, { ...form, clockHour: '17' })).toBe(false);
  });

  it('accepts unknown-time entries with absent clock fields without inventing an exact time', () => {
    const result = parse(JSON.stringify([{ ...entry, form: { ...form, unknownTime: true, clockHour: undefined, clockMinute: undefined } }]));
    expect(result[0].form).toMatchObject({ unknownTime: true, clockHour: '', clockMinute: '' });
  });
});

describe('bazi observation history', () => {
  it('keeps different observation months and years as separate entries', () => {
    expect(parseBaziHistory(JSON.stringify([
      entry,
      { ...entry, id: 'next-month', targetMonth: 6 },
      { ...entry, id: 'next-year', targetYear: 2027 },
    ]))).toHaveLength(3);
  });

  it('isolates invalid observation fields and preserves valid legacy year-only entries', () => {
    const parsed = parseBaziHistory(JSON.stringify([
      { ...entry, targetMonth: undefined },
      { ...entry, targetYear: null },
      { ...entry, targetMonth: 13 },
      { ...entry, targetYear: 'invalid' },
    ]));
    expect(parsed).toHaveLength(1);
    expect(parsed[0].targetYear).toBe(2026);
    expect(parsed[0].targetMonth).toBeUndefined();
  });
});

function mountStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const localStorage = {
    getItem: vi.fn((key: string) => data.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => { data.set(key, value); }),
    removeItem: vi.fn((key: string) => { data.delete(key); }),
  };
  const tab = Object.assign(new EventTarget(), { localStorage });
  vi.stubGlobal('window', tab);
  const storageEvent = (key: string | null) => tab.dispatchEvent(Object.assign(new Event('storage'), { key }));
  return { data, localStorage, tab, storageEvent };
}

describe('shared birth history store', () => {
  const other = { ...form, name: '测试乙' };
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('keeps the server render empty and does not read local data during hydration markup', () => {
    const { localStorage } = mountStorage({ bazi_history: JSON.stringify([entry]) });
    function Probe() {
      const people = useHistory();
      const observations = useBaziHistory();
      return [people.history.length, observations.history.length, people.enabled, observations.enabled].join('/');
    }
    expect(renderToStaticMarkup(createElement(Probe))).toBe('0/0/true/true');
    expect(localStorage.getItem).not.toHaveBeenCalled();
    expect(snapshot().recent.history).toHaveLength(1);
  });

  it('merges legacy stores newest-first without migrating, truncating or showing observation labels as identities', () => {
    const { localStorage } = mountStorage({
      ziwei_history: JSON.stringify([entry, { ...entry, id: 'other', savedAt: 200, form: other }]),
      bazi_history: JSON.stringify([
        { ...entry, id: 'may', savedAt: 300, form: paddedForm, label: '观2026年5月' },
        { ...entry, id: 'june', targetMonth: 6, savedAt: 150 },
      ]),
    });
    const state = snapshot();
    expect(snapshot()).toBe(state);
    expect(state.recent.history.map(item => item.id)).toEqual(['may', 'other']);
    expect(state.recent.history[0].label).not.toContain('观2026');
    expect(state.bazi.history.map(item => item.targetMonth)).toEqual([5, 6]);
    expect(localStorage.setItem).not.toHaveBeenCalled();
    expect(localStorage.removeItem).not.toHaveBeenCalled();
  });

  it('commits consecutive saves in one millisecond before navigation without requiring a mounted listener', () => {
    const { data } = mountStorage();
    vi.spyOn(Date, 'now').mockReturnValue(101);
    const { recent, bazi } = snapshot();
    recent.save(form);
    recent.save(other);
    expect(parseHistory(data.get('ziwei_history')!).map(item => item.form.name)).toEqual([other.name, form.name]);
    bazi.save(form, 2026);
    bazi.save(form, 2026, 5);
    bazi.save(paddedForm, 2026, 5);
    const next = snapshot();
    expect(next.bazi.history.map(item => item.targetMonth)).toEqual([5, undefined]);
    expect(next.recent.history).toHaveLength(2);
    expect(new Set([...next.recent.history, ...next.bazi.history].map(item => item.id)).size).toBe(4);
    expect(next.recent.save).toBe(recent.save);
    expect(next.bazi.save).toBe(bazi.save);
  });

  it('keeps oversized legacy lists intact on re-save and removes only the selected identity', () => {
    const legacy = Array.from({ length: 12 }, (_, index) => ({
      ...entry, id: String(index), form: { ...form, name: `合成命例${index}` },
    }));
    const raw = JSON.stringify(legacy);
    const { data } = mountStorage({ ziwei_history: raw, bazi_history: raw });
    const { recent, bazi } = snapshot();
    recent.save(legacy[0].form);
    expect(data.get('bazi_history')).toBe(raw);
    expect(parseHistory(data.get('ziwei_history')!)).toHaveLength(12);
    bazi.save(legacy[0].form, 2026, 5);
    expect(snapshot().bazi.history).toHaveLength(12);
    const current = snapshot().recent;
    current.remove(current.history[0].id);
    expect(snapshot().recent.history).toHaveLength(11);
    expect(snapshot().bazi.history).toHaveLength(11);
  });

  it('retains the original ten-item save limit per store, not across the merged view', () => {
    mountStorage();
    const { recent, bazi } = snapshot();
    for (let i = 0; i < 11; i++) {
      recent.save({ ...form, name: `合成命例${i}` });
      bazi.save(other, 2000 + i);
    }
    expect(snapshot().recent.history).toHaveLength(11);
    expect(snapshot().bazi.history.map(item => item.targetYear)).toEqual([2010, 2009, 2008, 2007, 2006, 2005, 2004, 2003, 2002, 2001]);
  });

  it('deletes one observation, then the selected person across stores, preserving similar forms', () => {
    mountStorage();
    const { recent, bazi } = snapshot();
    recent.save(form);
    recent.save(other);
    bazi.save(form, 2026, 5);
    bazi.save(paddedForm, 2026, 6);
    bazi.save(form, 2027);
    bazi.save({ ...form, unknownTime: true }, 2026);
    const may = snapshot().bazi.history.find(item => item.targetMonth === 5)!;
    snapshot().bazi.remove(may.id);
    expect(snapshot().bazi.history.map(item => item.targetMonth)).toEqual([undefined, undefined, 6]);
    expect(snapshot().recent.history).toHaveLength(3);
    const person = snapshot().recent.history.find(item => isSameHistoryForm(item.form, form))!;
    snapshot().recent.remove(person.id);
    expect(snapshot().recent.history).toHaveLength(2);
    expect(snapshot().bazi.history).toMatchObject([{ form: { unknownTime: true } }]);
    expect(snapshot().recent.history.some(item => isSameHistoryForm(item.form, form))).toBe(false);
  });

  it('disambiguates colliding legacy IDs and resolves a pending delete against the displayed identity', () => {
    const { data } = mountStorage({
      ziwei_history: JSON.stringify([entry]),
      bazi_history: JSON.stringify([{ ...entry, form: other, savedAt: 200 }, { ...entry, form: other, targetMonth: 6 }]),
    });
    const { recent, bazi } = snapshot();
    expect(new Set(recent.history.map(item => item.id)).size).toBe(2);
    expect(new Set(bazi.history.map(item => item.id)).size).toBe(2);
    bazi.remove(bazi.history[1].id);
    expect(snapshot().bazi.history.map(item => item.targetMonth)).toEqual([5]);
    data.set('ziwei_history', JSON.stringify([{ ...entry, savedAt: 300 }]));
    recent.remove(recent.history[0].id);
    expect(snapshot().recent.history).toMatchObject([{ form }]);
    expect(snapshot().bazi.history).toEqual([]);
  });

  it('shares a persistent opt-out even with old save callbacks; only an explicit clear removes both lists', () => {
    const { data, localStorage } = mountStorage({ unrelated: 'keep' });
    const { recent, bazi } = snapshot();
    expect(recent.enabled && bazi.enabled).toBe(true);
    recent.save(form);
    bazi.save(form, 2026);
    bazi.save(other, 2027);
    bazi.setEnabled(false);
    expect(snapshot().recent.enabled).toBe(false);
    expect(snapshot().bazi.enabled).toBe(false);
    const before = new Map(data);
    recent.save(other);
    bazi.save(form, 2028);
    expect(data).toEqual(before);
    expect(snapshot().recent.history).toHaveLength(2);
    expect(snapshot().bazi.history).toHaveLength(2);
    expect(localStorage.removeItem).not.toHaveBeenCalled();
    snapshot().bazi.remove(snapshot().bazi.history[0].id);
    expect(snapshot().bazi.history).toHaveLength(1);
    recent.clear();
    expect(snapshot().recent.history).toEqual([]);
    expect(snapshot().bazi.history).toEqual([]);
    expect(Object.fromEntries(data)).toEqual({ unrelated: 'keep', xuanshu_history_enabled: 'false' });
    mountStorage(Object.fromEntries(data));
    expect(snapshot().recent.enabled).toBe(false);
    recent.setEnabled(true);
    expect(snapshot().bazi.enabled).toBe(true);
    expect(snapshot().recent.history).toEqual([]);
    bazi.save(other, 2027);
    expect(snapshot().recent.history).toHaveLength(1);
  });

  it('notifies mounted siblings, tabs and restored pages, and reads fresh values before events arrive', () => {
    const { data, storageEvent, tab } = mountStorage();
    const first = vi.fn(() => snapshot().recent.history.length);
    const second = vi.fn(() => snapshot().bazi.enabled);
    const unsubscribe = subscribeBirthHistory(first);
    const detach = subscribeBirthHistory(second);
    const { recent, bazi } = snapshot();
    bazi.save(form, 2026);
    expect(first).toHaveLastReturnedWith(1);
    expect(second).toHaveLastReturnedWith(true);
    unsubscribe();
    data.set('xuanshu_history_enabled', 'false');
    recent.save(other);
    expect(data.has('ziwei_history')).toBe(false);
    storageEvent('xuanshu_history_enabled');
    expect(second).toHaveLastReturnedWith(false);
    data.delete('xuanshu_history_enabled');
    data.set('ziwei_history', JSON.stringify([entry]));
    recent.save(other);
    expect(parseHistory(data.get('ziwei_history')!)).toHaveLength(2);
    storageEvent('other_key');
    expect(second).toHaveBeenCalledTimes(3);
    storageEvent('ziwei_history');
    storageEvent('bazi_history');
    storageEvent(null);
    tab.dispatchEvent(new Event('pageshow'));
    expect(second).toHaveBeenCalledTimes(7);
    expect(first).toHaveBeenCalledTimes(1);
    detach();
    recent.clear();
    storageEvent('bazi_history');
    expect(second).toHaveBeenCalledTimes(7);
    expect(snapshot().recent.history).toEqual([]);
  });

  it('isolates corrupted or inaccessible storage without overwriting unreadable records', () => {
    const { data, localStorage } = mountStorage({
      ziwei_history: '{',
      bazi_history: JSON.stringify([entry]),
    });
    const { recent, bazi } = snapshot();
    expect(recent.history).toMatchObject([{ form }]);
    recent.save({ ...form, day: '31', month: '2' });
    bazi.save(form, 2026, 13);
    recent.remove('missing');
    expect(localStorage.setItem).not.toHaveBeenCalled();
    const before = new Map(data);
    localStorage.getItem.mockImplementation(key => {
      if (key === 'bazi_history') throw new Error('denied');
      return data.get(key) ?? null;
    });
    bazi.save(other, 2028);
    expect(data).toEqual(before);
    localStorage.setItem.mockImplementation(() => { throw new Error('full'); });
    recent.save(other);
    recent.setEnabled(false);
    expect(snapshot().bazi.enabled).toBe(false);
    localStorage.setItem.mockClear();
    recent.save(form);
    expect(localStorage.setItem).not.toHaveBeenCalled();
    const tab = new EventTarget();
    Object.defineProperty(tab, 'localStorage', { get() { throw new Error('blocked'); } });
    vi.stubGlobal('window', tab);
    expect(snapshot().recent.history).toEqual([]);
    expect(() => {
      recent.save(form);
      bazi.save(form, 2026);
      bazi.remove(entry.id);
      recent.clear();
      recent.setEnabled(false);
    }).not.toThrow();
    expect(data).toEqual(before);
  });
});
