import { getShanghaiDateTimeParts } from '@/lib/shared/shanghai-date';
import {
  daysInGregorianMonth, formatZiweiTargetDate, formatZiweiTargetTime, isValidZiweiTargetMoment,
  MAX_LIUNIAN_YEAR, MIN_LIUNIAN_YEAR, type ZiweiTargetMoment,
} from '@/lib/ziwei/time-navigation';
import type { BaziLuckInfo } from './types';

export type Observation = ZiweiTargetMoment;
export const MIN_YEAR = MIN_LIUNIAN_YEAR;
export const MAX_YEAR = MAX_LIUNIAN_YEAR;
export const dateText = formatZiweiTargetDate;
export const timeText = formatZiweiTargetTime;
export const validObservation = isValidZiweiTargetMoment;

export function observationOf(luck: BaziLuckInfo): Observation {
  return {
    year: luck.currentYear, month: luck.currentMonth, day: luck.currentDay,
    hour: luck.currentHour, minute: luck.currentMinute,
  };
}

export function observationFields(value: Observation) {
  return {
    targetYear: value.year, targetMonth: value.month, targetDay: value.day,
    targetHour: value.hour, targetMinute: value.minute,
  };
}

const fields = { ty: 'year', tm: 'month', td: 'day', th: 'hour', tmi: 'minute' } as const;
const keys = Object.keys(fields) as (keyof typeof fields)[];

export function writeObservation(params: URLSearchParams, value: Observation) {
  for (const key of keys) params.set(key, String(value[fields[key]]));
}

// Legacy shares contain only year and month. Clamp a missing day, never a supplied one.
export function readObservation(params: URLSearchParams, now = getShanghaiDateTimeParts()): Observation | null {
  const value = { ...now };
  if (params.has('th') !== params.has('tmi')) return null;
  for (const key of keys) {
    const raw = params.get(key);
    if (raw === null) continue;
    if (!/^\d+$/.test(raw)) return null;
    value[fields[key]] = Number(raw);
  }
  if (!params.has('td')) value.day = Math.min(value.day, daysInGregorianMonth(value.year, value.month));
  return validObservation(value) ? value : null;
}

export function observationInput(date: string, time: string): Observation | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const value = { year, month, day, hour, minute };
  return validObservation(value) ? value : null;
}

export function atYear(current: Observation, year: number): Observation {
  return { ...current, year, day: Math.min(current.day, daysInGregorianMonth(year, current.month)) };
}

export function shiftObservation(current: Observation, hours: number): Observation {
  // Calendar arithmetic in Beijing wall time, independent of the device's local time zone/DST.
  const date = new Date(Date.UTC(current.year, current.month - 1, current.day, current.hour + hours));
  return {
    year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate(),
    hour: date.getUTCHours(), minute: current.minute,
  };
}
