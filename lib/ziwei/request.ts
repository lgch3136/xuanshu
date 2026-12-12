import type { BirthInfo } from './types';
import { MAX_BIRTH_YEAR, MIN_BIRTH_YEAR } from '@/lib/shared/date-limits';
import { calcLongitudeAdjustedClock } from './share';
import { parseBirthReferenceMetadata } from '@/lib/shared/birth-reference-metadata';
import { getZiweiTargetHourIndex } from './time-navigation';

const MAX_TEXT_LENGTH = 40;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function validDate(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function optionalText(value: unknown) {
  if (typeof value !== 'string') return undefined;
  const text = value.trim().slice(0, MAX_TEXT_LENGTH);
  return text || undefined;
}

export function parseZiweiBirthInfo(value: unknown): { birthInfo: BirthInfo } | { error: string } {
  if (!isRecord(value)) return { error: '出生信息不完整' };
  if (value.unknownTime !== undefined && typeof value.unknownTime !== 'boolean') {
    return { error: '出生时间未知标记格式不正确' };
  }
  const { year, month, day, hour, gender } = value;
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    !Number.isInteger(hour) ||
    (gender !== 'male' && gender !== 'female')
  ) {
    return { error: '出生信息不完整' };
  }

  const normalizedYear = year as number;
  const normalizedMonth = month as number;
  const normalizedDay = day as number;
  const unknownTime = value.unknownTime === true;
  const normalizedHour = unknownTime ? 0 : hour as number;
  if (
    normalizedYear < MIN_BIRTH_YEAR ||
    normalizedYear > MAX_BIRTH_YEAR ||
    normalizedMonth < 1 ||
    normalizedMonth > 12 ||
    !validDate(normalizedYear, normalizedMonth, normalizedDay) ||
    normalizedHour < 0 ||
    normalizedHour > 12
  ) {
    return { error: '出生信息超出支持范围' };
  }

  const longitude = typeof value.longitude === 'number' && Number.isFinite(value.longitude)
    ? value.longitude
    : undefined;
  if (value.longitude !== undefined && (longitude === undefined || longitude < -180 || longitude > 180)) {
    return { error: '出生地经度超出支持范围' };
  }
  const referenceMetadata = parseBirthReferenceMetadata(value);
  if ('error' in referenceMetadata) return referenceMetadata;
  const clockHour = Number.isInteger(value.clockHour) ? value.clockHour as number : undefined;
  const clockMinute = Number.isInteger(value.clockMinute) ? value.clockMinute as number : undefined;
  if (!unknownTime && (
    (value.clockHour !== undefined && clockHour === undefined) ||
    (value.clockMinute !== undefined && clockMinute === undefined) ||
    (clockHour !== undefined && (clockHour < 0 || clockHour > 23)) ||
    (clockMinute !== undefined && (clockMinute < 0 || clockMinute > 59)) ||
    ((clockHour === undefined) !== (clockMinute === undefined))
  )) {
    return { error: '出生时间超出支持范围' };
  }
  let localMeanSolar: {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
  } | undefined;
  if (!unknownTime && clockHour !== undefined && clockMinute !== undefined) {
    const standardMeridian = referenceMetadata.metadata.utcOffsetMinutes !== undefined
      ? referenceMetadata.metadata.utcOffsetMinutes / 4
      : 120;
    const adjusted = calcLongitudeAdjustedClock(clockHour, clockMinute, longitude ?? standardMeridian, standardMeridian);
    const date = new Date(Date.UTC(normalizedYear, normalizedMonth - 1, normalizedDay + adjusted.dayOffset));
    localMeanSolar = {
      year: date.getUTCFullYear(),
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate(),
      hour: adjusted.clockHour,
      minute: adjusted.clockMinute,
    };
  }

  return {
    birthInfo: {
      year: normalizedYear,
      month: normalizedMonth,
      day: normalizedDay,
      hour: localMeanSolar ? getZiweiTargetHourIndex(localMeanSolar.hour) : normalizedHour,
      clockHour: unknownTime ? undefined : clockHour,
      clockMinute: unknownTime ? undefined : clockMinute,
      localMeanSolarYear: localMeanSolar?.year,
      localMeanSolarMonth: localMeanSolar?.month,
      localMeanSolarDay: localMeanSolar?.day,
      localMeanSolarHour: localMeanSolar?.hour,
      localMeanSolarMinute: localMeanSolar?.minute,
      unknownTime,
      gender,
      name: optionalText(value.name),
      province: optionalText(value.province),
      city: optionalText(value.city),
      longitude,
      ...referenceMetadata.metadata,
    },
  };
}
