import type { BaziBirthInfo } from './types';
import { MAX_BIRTH_YEAR, MIN_BIRTH_YEAR } from '@/lib/shared/date-limits';
import { calcLongitudeAdjustedClock } from '@/lib/ziwei/share';
import { getShanghaiDateParts } from '@/lib/shared/shanghai-date';
import { parseBirthReferenceMetadata } from '@/lib/shared/birth-reference-metadata';
import { getZiweiTargetHourIndex } from '@/lib/ziwei/time-navigation';

export interface SanitizedBaziMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ParsedBaziRequest {
  birthInfo: BaziBirthInfo;
}

export interface ParsedBaziInterpretRequest extends ParsedBaziRequest {
  messages: SanitizedBaziMessage[];
}

const MIN_TARGET_YEAR = 1900;
const MAX_TARGET_YEAR = 2100;
const MAX_INTERPRET_MESSAGES = 6;
const MAX_INTERPRET_MESSAGE_LENGTH = 1200;
const MAX_TEXT_LENGTH = 40;

function isValidGregorianDate(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function isRecord(input: unknown): input is Record<string, unknown> {
  return Boolean(input) && typeof input === 'object' && !Array.isArray(input);
}

function parseInteger(input: unknown) {
  return typeof input === 'number' && Number.isInteger(input) ? input : undefined;
}

function optionalText(input: unknown) {
  if (typeof input !== 'string') return undefined;
  const text = input.trim().slice(0, MAX_TEXT_LENGTH);
  return text || undefined;
}

export function parseBaziBirthInfo(input: unknown): ParsedBaziRequest | { error: string } {
  if (!isRecord(input)) return { error: '出生信息不完整' };
  if (input.unknownTime !== undefined && typeof input.unknownTime !== 'boolean') {
    return { error: '出生时间未知标记格式不正确' };
  }

  const year = parseInteger(input.year);
  const month = parseInteger(input.month);
  const day = parseInteger(input.day);
  const hour = parseInteger(input.hour);
  const gender = input.gender;

  if (
    year === undefined ||
    month === undefined ||
    day === undefined ||
    hour === undefined ||
    (gender !== 'male' && gender !== 'female')
  ) {
    return { error: '出生信息不完整' };
  }

  if (
    year < MIN_BIRTH_YEAR ||
    year > MAX_BIRTH_YEAR ||
    month < 1 ||
    month > 12 ||
    !isValidGregorianDate(year, month, day) ||
    hour < 0 ||
    hour > 12
  ) {
    return { error: '出生信息超出支持范围' };
  }

  if (['targetYear', 'targetMonth', 'targetDay', 'targetHour', 'targetMinute']
    .some(field => input[field] !== undefined && parseInteger(input[field]) === undefined)) {
    return { error: '观察日期和时间须为整数' };
  }
  const targetYear = parseInteger(input.targetYear);
  if (targetYear !== undefined && (targetYear < MIN_TARGET_YEAR || targetYear > MAX_TARGET_YEAR)) {
    return { error: '观察年份范围：1900-2100' };
  }
  const targetMonth = parseInteger(input.targetMonth);
  if (targetMonth !== undefined && (targetMonth < 1 || targetMonth > 12)) {
    return { error: '观察月份范围：1-12' };
  }
  const targetDay = parseInteger(input.targetDay);
  if (targetDay !== undefined) {
    const shanghaiToday = getShanghaiDateParts();
    const observedYear = targetYear ?? shanghaiToday.year;
    const observedMonth = targetMonth ?? shanghaiToday.month;
    if (!isValidGregorianDate(observedYear, observedMonth, targetDay)) {
      return { error: '观察日期不是有效的公历日期' };
    }
  }
  const targetHour = parseInteger(input.targetHour);
  const targetMinute = parseInteger(input.targetMinute);
  if (
    (targetHour !== undefined && (targetHour < 0 || targetHour > 23))
    || (targetMinute !== undefined && (targetMinute < 0 || targetMinute > 59))
    || ((targetHour === undefined) !== (targetMinute === undefined))
  ) {
    return { error: '观察时刻请使用 00:00-23:59' };
  }
  const unknownTime = input.unknownTime === true;
  const clockHour = parseInteger(input.clockHour);
  const clockMinute = parseInteger(input.clockMinute);
  if (!unknownTime && (
    (input.clockHour !== undefined && clockHour === undefined) ||
    (input.clockMinute !== undefined && clockMinute === undefined) ||
    (clockHour !== undefined && (clockHour < 0 || clockHour > 23)) ||
    (clockMinute !== undefined && (clockMinute < 0 || clockMinute > 59)) ||
    ((clockHour === undefined) !== (clockMinute === undefined))
  )) {
    return { error: '出生时间超出支持范围' };
  }
  const longitude = typeof input.longitude === 'number' && Number.isFinite(input.longitude)
    ? input.longitude
    : undefined;
  if (input.longitude !== undefined && (longitude === undefined || longitude < -180 || longitude > 180)) {
    return { error: '出生地经度超出支持范围' };
  }
  const referenceMetadata = parseBirthReferenceMetadata(input);
  if ('error' in referenceMetadata) return referenceMetadata;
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
    const date = new Date(Date.UTC(year, month - 1, day + adjusted.dayOffset));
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
      year,
      month,
      day,
      hour: unknownTime ? 0 : localMeanSolar ? getZiweiTargetHourIndex(localMeanSolar.hour) : hour,
      clockHour: unknownTime ? undefined : clockHour,
      clockMinute: unknownTime ? undefined : clockMinute,
      localMeanSolarYear: localMeanSolar?.year,
      localMeanSolarMonth: localMeanSolar?.month,
      localMeanSolarDay: localMeanSolar?.day,
      localMeanSolarHour: localMeanSolar?.hour,
      localMeanSolarMinute: localMeanSolar?.minute,
      gender,
      name: optionalText(input.name),
      province: optionalText(input.province),
      city: optionalText(input.city),
      longitude,
      unknownTime,
      targetYear,
      targetMonth,
      targetDay,
      targetHour,
      targetMinute,
      ...referenceMetadata.metadata,
    },
  };
}

export function sanitizeBaziMessages(input: unknown): SanitizedBaziMessage[] {
  if (!Array.isArray(input)) return [];

  return input
    .filter((message): message is Record<string, unknown> => isRecord(message) && typeof message.content === 'string')
    .map(message => ({
      role: (message.role === 'assistant' ? 'assistant' : 'user') as SanitizedBaziMessage['role'],
      content: (message.content as string).trim().slice(0, MAX_INTERPRET_MESSAGE_LENGTH),
    }))
    .filter(message => message.content.length > 0)
    .slice(-MAX_INTERPRET_MESSAGES);
}

export function parseBaziInterpretRequest(input: unknown): ParsedBaziInterpretRequest | { error: string } {
  if (!isRecord(input)) return { error: '出生信息不完整' };

  const source = isRecord(input.birthInfo) ? { ...input.birthInfo } : undefined;
  if (!source) return { error: '出生信息不完整' };
  if (input.targetYear !== undefined) source.targetYear = input.targetYear;
  if (input.targetMonth !== undefined) source.targetMonth = input.targetMonth;
  if (input.targetDay !== undefined) source.targetDay = input.targetDay;
  if (input.targetHour !== undefined) source.targetHour = input.targetHour;
  if (input.targetMinute !== undefined) source.targetMinute = input.targetMinute;

  const parsed = parseBaziBirthInfo(source);
  if ('error' in parsed) return parsed;

  return {
    birthInfo: parsed.birthInfo,
    messages: sanitizeBaziMessages(input.messages),
  };
}
