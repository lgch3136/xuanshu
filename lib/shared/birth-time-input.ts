import type { BirthFormState } from '@/components/BirthForm';
import { calcTrueSolarBranch } from '@/lib/ziwei/share';
import { isValidBirthClock } from './birth-form-validation';

export function selectBirthBranch(form: BirthFormState, index: number, meridian = 120): BirthFormState {
  if (!Number.isInteger(index) || index < 0 || index > 11) return form;
  // Keep the selected local shichen at its midpoint, expressed as civil time.
  const minutes = ((index * 120 - Math.round((form.longitude - meridian) * 4)) % 1440 + 1440) % 1440;
  return {
    ...form, unknownTime: false, timePrecision: 'shichen',
    clockHour: String(Math.floor(minutes / 60)), clockMinute: String(minutes % 60),
  };
}

export function withBirthLocation(
  form: BirthFormState,
  location: Pick<BirthFormState, 'longitude' | 'city' | 'province'>,
  meridian = 120,
): BirthFormState {
  const next = { ...form, ...location };
  if (form.timePrecision !== 'shichen' || !isValidBirthClock(form.clockHour, form.clockMinute)) return next;
  const index = calcTrueSolarBranch(Number(form.clockHour), Number(form.clockMinute), form.longitude, meridian);
  return { ...selectBirthBranch(next, index, meridian), unknownTime: form.unknownTime };
}

export function changeBirthCalendar(form: BirthFormState, field: 'year' | 'month', value: string) {
  const next = { ...form, [field]: value };
  if (!next.month || !next.day) return next;
  // Use a leap year until the user has entered the entire year.
  const year = /^\d{4}$/.test(next.year) ? Number(next.year) : 2000;
  const lastDay = new Date(Date.UTC(year, Number(next.month), 0)).getUTCDate();
  return Number(next.day) > lastDay ? { ...next, day: '' } : next;
}
