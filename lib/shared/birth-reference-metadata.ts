import type { BirthInfo } from '@/lib/ziwei/types';

type BirthReferenceMetadata = Pick<
  BirthInfo,
  | 'timeZone'
  | 'utcOffsetMinutes'
  | 'solarTermYear'
  | 'solarTermMonth'
  | 'solarTermDay'
  | 'solarTermHour'
  | 'solarTermMinute'
  | 'referenceId'
  | 'referenceRevision'
  | 'sourceTimePrecision'
>;

function optionalText(value: unknown) {
  if (typeof value !== 'string') return undefined;
  const text = value.trim().slice(0, 80);
  return text || undefined;
}

function optionalInteger(value: unknown) {
  return typeof value === 'number' && Number.isInteger(value) ? value : undefined;
}

function isValidDate(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function parseBirthReferenceMetadata(
  input: Record<string, unknown>,
): { metadata: BirthReferenceMetadata } | { error: string } {
  const utcOffsetMinutes = optionalInteger(input.utcOffsetMinutes);
  if (input.utcOffsetMinutes !== undefined && (
    utcOffsetMinutes === undefined || utcOffsetMinutes < -840 || utcOffsetMinutes > 840
  )) {
    return { error: '出生时区偏移超出支持范围' };
  }

  const rawSolarTermValues = [
    input.solarTermYear,
    input.solarTermMonth,
    input.solarTermDay,
    input.solarTermHour,
    input.solarTermMinute,
  ] as const;
  const solarTermValues = rawSolarTermValues.map(optionalInteger);
  const hasSomeSolarTermValue = rawSolarTermValues.some(value => value !== undefined);
  const hasAllSolarTermValues = solarTermValues.every(value => value !== undefined);
  if (hasSomeSolarTermValue && !hasAllSolarTermValues) {
    return { error: '节气换算时刻不完整' };
  }

  const [solarTermYear, solarTermMonth, solarTermDay, solarTermHour, solarTermMinute] = solarTermValues;
  if (hasAllSolarTermValues && (
    !isValidDate(solarTermYear!, solarTermMonth!, solarTermDay!) ||
    solarTermHour! < 0 || solarTermHour! > 23 ||
    solarTermMinute! < 0 || solarTermMinute! > 59
  )) {
    return { error: '节气换算时刻超出支持范围' };
  }

  const referenceRevision = optionalInteger(input.referenceRevision);
  if (referenceRevision !== undefined && referenceRevision < 1) {
    return { error: '命例资料版本无效' };
  }
  const sourceTimePrecision = optionalText(input.sourceTimePrecision);
  const allowedPrecisions = new Set(['minute', 'rounded', 'hour', 'range', 'shichen', 'unknown']);
  if (sourceTimePrecision && !allowedPrecisions.has(sourceTimePrecision)) {
    return { error: '命例时间精度无效' };
  }

  return {
    metadata: {
      timeZone: optionalText(input.timeZone),
      utcOffsetMinutes,
      solarTermYear,
      solarTermMonth,
      solarTermDay,
      solarTermHour,
      solarTermMinute,
      referenceId: optionalText(input.referenceId),
      referenceRevision,
      sourceTimePrecision: sourceTimePrecision as BirthReferenceMetadata['sourceTimePrecision'],
    },
  };
}
