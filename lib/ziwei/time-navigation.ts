import { getShanghaiDateTimeParts } from '@/lib/shared/shanghai-date';
import type { BirthInfo, ZiweiChart } from './types';

export const MIN_LIUNIAN_YEAR = 1900;
export const MAX_LIUNIAN_YEAR = 2100;

export interface ZiweiTargetMoment {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

export function getDefaultZiweiTargetMoment(): ZiweiTargetMoment {
  return getShanghaiDateTimeParts();
}

export function normalizeLiunianYear(value: string | number): number {
  const parsed = typeof value === 'number' ? value : parseInt(value, 10);
  if (!Number.isInteger(parsed)) return getDefaultZiweiTargetMoment().year;
  return Math.min(MAX_LIUNIAN_YEAR, Math.max(MIN_LIUNIAN_YEAR, parsed));
}

export function daysInGregorianMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function normalizeZiweiTargetMoment(
  value: Partial<Record<keyof ZiweiTargetMoment, string | number | null | undefined>>,
  fallback = getDefaultZiweiTargetMoment(),
): ZiweiTargetMoment {
  const parse = (input: string | number | null | undefined, defaultValue: number) => {
    const parsed = typeof input === 'number' ? input : parseInt(input ?? '', 10);
    return Number.isInteger(parsed) ? parsed : defaultValue;
  };
  const year = normalizeLiunianYear(parse(value.year, fallback.year));
  const month = Math.min(12, Math.max(1, parse(value.month, fallback.month)));
  const day = Math.min(
    daysInGregorianMonth(year, month),
    Math.max(1, parse(value.day, fallback.day)),
  );
  const hour = Math.min(23, Math.max(0, parse(value.hour, fallback.hour)));
  const minute = Math.min(59, Math.max(0, parse(value.minute, fallback.minute)));
  return { year, month, day, hour, minute };
}

export function isValidZiweiTargetMoment(value: ZiweiTargetMoment): boolean {
  if (!Number.isInteger(value.year) || value.year < MIN_LIUNIAN_YEAR || value.year > MAX_LIUNIAN_YEAR) return false;
  if (!Number.isInteger(value.month) || value.month < 1 || value.month > 12) return false;
  if (!Number.isInteger(value.day) || value.day < 1 || value.day > daysInGregorianMonth(value.year, value.month)) return false;
  return Number.isInteger(value.hour) && value.hour >= 0 && value.hour <= 23
    && Number.isInteger(value.minute) && value.minute >= 0 && value.minute <= 59;
}

export function getZiweiTargetHourIndex(hour: number): number {
  if (hour === 0) return 0;
  if (hour === 23) return 12;
  return Math.floor((hour + 1) / 2);
}

type CalendarDate = Pick<ZiweiTargetMoment, 'year' | 'month' | 'day'>;

export function formatZiweiTargetDate(value: CalendarDate): string {
  return `${value.year}-${String(value.month).padStart(2, '0')}-${String(value.day).padStart(2, '0')}`;
}

export function formatZiweiTargetTime(value: ZiweiTargetMoment): string {
  return `${String(value.hour).padStart(2, '0')}:${String(value.minute).padStart(2, '0')}`;
}

/** 观察时刻用北京时间；不能把经度校正后的排盘时间当作出生瞬间。 */
export function getZiweiBirthMoment(birth: BirthInfo): ZiweiTargetMoment {
  const exact = !birth.unknownTime && birth.clockHour !== undefined && birth.clockMinute !== undefined
    && (!birth.sourceTimePrecision || birth.sourceTimePrecision === 'minute');
  const offset = 480 - (birth.utcOffsetMinutes ?? 480);
  const date = new Date(Date.UTC(
    birth.year, birth.month - 1, birth.day,
    exact ? birth.clockHour : 0,
    offset + (exact ? birth.clockMinute ?? 0 : 0),
  ));
  return {
    year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate(),
    hour: date.getUTCHours(), minute: date.getUTCMinutes(),
  };
}

export function isBeforeZiweiBirth(birth: BirthInfo, target: ZiweiTargetMoment): boolean {
  const earliest = getZiweiBirthMoment(birth);
  const date = formatZiweiTargetDate(target);
  const firstDate = formatZiweiTargetDate(earliest);
  return date < firstDate || (date === firstDate && formatZiweiTargetTime(target) < formatZiweiTargetTime(earliest));
}

/** 年份参数均为农历年号；精确日期不能直接用公历年份相减。 */
export function getNominalAge(birthYear: number, targetYear: number): number {
  return targetYear - birthYear + 1;
}

/** 地方平太阳时先过春节、北京仍在除夕时，已出生者仍从虚岁一岁起。 */
export function resolveZiweiAge(age: number, birth: BirthInfo, target: ZiweiTargetMoment): number {
  return age === 0 && !isBeforeZiweiBirth(birth, target) ? 1 : age;
}

export function getDaXianYearRange(
  lunarBirthYear: number,
  startAge: number,
  endAge: number,
): [number, number] {
  return [lunarBirthYear + startAge - 1, lunarBirthYear + endAge - 1];
}

/** 年度盘以该年年中定位；精确合参以服务端给出的春节边界定位。 */
export function getDaXianIndexForTarget(
  chart: Pick<ZiweiChart, 'birthInfo' | 'daXians' | 'lunarInfo'>,
  target: number | ZiweiTargetMoment,
): number {
  if (typeof target === 'number') {
    if (!Number.isInteger(target) || target < MIN_LIUNIAN_YEAR || target > MAX_LIUNIAN_YEAR
      || target < chart.birthInfo.year) return -1;
    const age = getNominalAge(chart.lunarInfo.lunarYear, target);
    return chart.daXians.findIndex(dx => dx.startAge <= age && age <= dx.endAge);
  }
  if (!isValidZiweiTargetMoment(target) || isBeforeZiweiBirth(chart.birthInfo, target)) return -1;
  const date = formatZiweiTargetDate(target);
  return chart.daXians.findIndex(dx => dx.startDate && dx.endDate && dx.startDate <= date && date <= dx.endDate);
}
