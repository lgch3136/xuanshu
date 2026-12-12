import type { BirthFormState } from '@/components/BirthForm';
import { formatBirthFormTime } from '@/lib/ziwei/share';

export interface StoredBirthHistoryEntry {
  id: string;
  label: string;
  form: BirthFormState;
  savedAt: number;
}

export interface BaziHistoryEntry extends StoredBirthHistoryEntry {
  targetYear: number;
  targetMonth?: number;
}

export function buildBirthHistoryLabel(form: BirthFormState) {
  return [
    form.name,
    `${form.year}年${form.month}月${form.day}日`,
    formatBirthFormTime(form),
    form.city || form.province || '',
    form.gender === 'male' ? '男' : '女',
  ].filter(Boolean).join(' · ');
}

export function buildBaziHistoryLabel(form: BirthFormState, targetYear: number, targetMonth?: number) {
  return `${buildBirthHistoryLabel(form)} · 观${targetYear}${targetMonth ? `年${targetMonth}月` : ''}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function integerText(value: unknown, min: number, max: number): string | undefined {
  if (typeof value !== 'string' || !/^\d+$/.test(value.trim())) return undefined;
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= min && number <= max ? String(number) : undefined;
}

export function normalizeBirthHistoryForm(value: unknown): BirthFormState | undefined {
  if (!isRecord(value)) return undefined;
  const year = integerText(value.year, 100, 9999);
  const month = integerText(value.month, 1, 12);
  const day = integerText(value.day, 1, 31);
  if (!year || !month || !day) return undefined;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (date.getUTCFullYear() !== Number(year) || date.getUTCMonth() + 1 !== Number(month) || date.getUTCDate() !== Number(day)) {
    return undefined;
  }
  if (value.gender !== 'male' && value.gender !== 'female') return undefined;
  if (value.unknownTime !== undefined && typeof value.unknownTime !== 'boolean') return undefined;
  if (value.timePrecision !== undefined && value.timePrecision !== 'clock' && value.timePrecision !== 'shichen') return undefined;
  if (['name', 'province', 'city'].some(key => value[key] !== undefined && typeof value[key] !== 'string')) return undefined;
  if (typeof value.longitude !== 'number' || !Number.isFinite(value.longitude) || Math.abs(value.longitude) > 180) return undefined;

  const unknownTime = value.unknownTime === true;
  const clockHour = unknownTime ? '' : integerText(value.clockHour, 0, 23);
  const clockMinute = unknownTime ? '' : integerText(value.clockMinute, 0, 59);
  if (clockHour === undefined || clockMinute === undefined) return undefined;
  return {
    name: (value.name as string | undefined) ?? '',
    year, month, day, clockHour, clockMinute, unknownTime,
    timePrecision: value.timePrecision,
    province: (value.province as string | undefined) ?? '',
    city: (value.city as string | undefined) ?? '',
    longitude: value.longitude,
    gender: value.gender,
  };
}

export function isSameBirthHistoryForm(left: BirthFormState, right: BirthFormState): boolean {
  const a = normalizeBirthHistoryForm(left);
  const b = normalizeBirthHistoryForm(right);
  if (!a || !b) return false;
  return a.name.trim() === b.name.trim()
    && a.year === b.year && a.month === b.month && a.day === b.day
    && a.gender === b.gender && a.unknownTime === b.unknownTime
    && (a.unknownTime || (a.timePrecision ?? 'clock') === (b.timePrecision ?? 'clock'))
    && a.clockHour === b.clockHour && a.clockMinute === b.clockMinute
    && a.province.trim() === b.province.trim() && a.city.trim() === b.city.trim()
    && a.longitude === b.longitude;
}

export function isSameBaziHistoryEntry(entry: BaziHistoryEntry, form: BirthFormState, targetYear: number, targetMonth?: number) {
  return entry.targetYear === targetYear && (entry.targetMonth ?? 0) === (targetMonth ?? 0)
    && isSameBirthHistoryForm(entry.form, form);
}

export function isValidBaziTarget(targetYear: unknown, targetMonth: unknown): boolean {
  return typeof targetYear === 'number' && Number.isInteger(targetYear) && targetYear >= 1900 && targetYear <= 2100
    && (targetMonth === undefined || (typeof targetMonth === 'number' && Number.isInteger(targetMonth) && targetMonth >= 1 && targetMonth <= 12));
}

function newestDistinct<T extends StoredBirthHistoryEntry>(
  entries: T[],
  sameEntry: (left: T, right: T) => boolean,
): T[] {
  const result: T[] = [];
  const ids = new Set(entries.map(item => item.id));
  const used = new Set<string>();
  for (const entry of entries.sort((a, b) => b.savedAt - a.savedAt)) {
    if (result.some(previous => sameEntry(previous, entry))) continue;
    // Legacy IDs were timestamps. Disambiguate collisions without rewriting storage on read.
    let id = entry.id;
    if (used.has(id)) {
      let suffix = 1;
      do { id = `${entry.id}:${suffix++}`; } while (ids.has(id) || used.has(id));
    }
    used.add(id);
    result.push(id === entry.id ? entry : { ...entry, id });
  }
  return result;
}

export function parseStoredBirthHistory<T extends StoredBirthHistoryEntry>(
  raw: string | null,
  parseEntry: (entry: StoredBirthHistoryEntry, source: Record<string, unknown>) => T | undefined,
  sameEntry: (left: T, right: T) => boolean,
): T[] {
  let values: unknown;
  try { values = JSON.parse(raw ?? '[]'); } catch { return []; }
  if (!Array.isArray(values)) return [];

  const entries: T[] = [];
  for (const value of values) {
    if (!isRecord(value) || typeof value.id !== 'string' || !value.id
      || typeof value.label !== 'string' || typeof value.savedAt !== 'number'
      || !Number.isFinite(value.savedAt) || value.savedAt < 0) continue;
    const form = normalizeBirthHistoryForm(value.form);
    if (!form) continue;
    const entry = parseEntry({ id: value.id, label: value.label, savedAt: value.savedAt, form }, value);
    if (entry) entries.push(entry);
  }
  // Reading never rewrites storage or truncates distinct valid records.
  return newestDistinct(entries, sameEntry);
}

function samePerson(left: StoredBirthHistoryEntry, right: StoredBirthHistoryEntry) {
  return isSameBirthHistoryForm(left.form, right.form);
}

export function parseHistory(raw: string | null): StoredBirthHistoryEntry[] {
  return parseStoredBirthHistory(raw, entry => entry, samePerson);
}

export function parseBaziHistory(raw: string | null): BaziHistoryEntry[] {
  return parseStoredBirthHistory<BaziHistoryEntry>(raw, (entry, source) => {
    if (!isValidBaziTarget(source.targetYear, source.targetMonth)) return undefined;
    return { ...entry, targetYear: source.targetYear as number, targetMonth: source.targetMonth as number | undefined };
  }, (left, right) => isSameBaziHistoryEntry(left, right.form, right.targetYear, right.targetMonth));
}

export function mergeBirthHistory(ziwei: StoredBirthHistoryEntry[], observations: BaziHistoryEntry[]) {
  const people = observations.map(({ id, form, savedAt }) => ({ id, form, savedAt, label: buildBirthHistoryLabel(form) }));
  return newestDistinct([...ziwei, ...people], samePerson);
}
