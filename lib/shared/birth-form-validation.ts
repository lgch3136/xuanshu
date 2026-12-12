import type { BirthFormState } from '@/components/BirthForm';
import { MAX_BIRTH_YEAR, MIN_BIRTH_YEAR } from './date-limits';

export function isBirthFormInteger(value: unknown, min: number, max: number): boolean {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return false;
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= min && number <= max;
}

export function isValidBirthClock(hour: unknown, minute: unknown): boolean {
  return isBirthFormInteger(hour, 0, 23) && isBirthFormInteger(minute, 0, 59);
}

export function isValidBirthDate(year: unknown, month: unknown, day: unknown): boolean {
  if (!isBirthFormInteger(year, MIN_BIRTH_YEAR, MAX_BIRTH_YEAR)
    || !isBirthFormInteger(month, 1, 12) || !isBirthFormInteger(day, 1, 31)) return false;
  const y = Number(year), m = Number(month), d = Number(day);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export function isCompleteBirthForm(form: BirthFormState | null | undefined): form is BirthFormState {
  if (!form || (form.gender !== 'male' && form.gender !== 'female')) return false;
  if (!Number.isFinite(form.longitude) || Math.abs(form.longitude) > 180) return false;
  if (!isValidBirthDate(form.year, form.month, form.day)) return false;
  return form.unknownTime === true
    || (form.unknownTime === false && isValidBirthClock(form.clockHour, form.clockMinute));
}

export function firstIncompletePartner(a: BirthFormState | null, b: BirthFormState | null) {
  if (!isCompleteBirthForm(a)) return 'a';
  if (!isCompleteBirthForm(b)) return 'b';
  return null;
}
