import { describe, expect, it } from 'vitest';
import type { BirthFormState } from '@/components/BirthForm';
import { MAX_BIRTH_YEAR, MIN_BIRTH_YEAR } from '@/lib/shared/date-limits';
import { firstIncompletePartner, isCompleteBirthForm, isValidBirthClock, isValidBirthDate } from '@/lib/shared/birth-form-validation';

const form: BirthFormState = {
  name: '', year: '1990', month: '5', day: '18', clockHour: '0', clockMinute: '5',
  unknownTime: false, province: '', city: '', longitude: 120, gender: 'male',
};

describe('birth form validation', () => {
  it.each([['0', '0'], ['00', '05'], ['23', '59']])('accepts clock boundaries and leading zeroes: %s:%s', (hour, minute) => {
    expect(isValidBirthClock(hour, minute)).toBe(true);
  });

  it.each([
    ['', '5'], ['1', ''], ['24', '0'], ['1', '60'], ['-1', '5'],
    ['1.5', '5'], ['2e1', '5'], ['1', '5.5'], ['1', '1e1'], ['1x', '5'],
  ])('rejects invalid clock text before conversion: %s:%s', (hour, minute) => {
    expect(isValidBirthClock(hour, minute)).toBe(false);
  });

  it('accepts supported years and real leap days', () => {
    expect(isValidBirthDate(String(MIN_BIRTH_YEAR), '1', '1')).toBe(true);
    expect(isValidBirthDate(String(MAX_BIRTH_YEAR), '12', '31')).toBe(true);
    expect(isValidBirthDate('2000', '02', '29')).toBe(true);
  });

  it.each([
    ['1900', '2', '29'], ['2024', '4', '31'], ['2024', '0', '1'], ['2024', '13', '1'],
    ['1990.5', '5', '18'], ['2e3', '5', '18'], ['1990', '5.5', '18'], ['1990', '5', '1e1'],
    [String(MIN_BIRTH_YEAR - 1), '1', '1'], [String(MAX_BIRTH_YEAR + 1), '1', '1'],
  ])('rejects invalid calendar fields: %s-%s-%s', (year, month, day) => {
    expect(isValidBirthDate(year, month, day)).toBe(false);
  });
});

describe('birth submission guard', () => {
  const check = isCompleteBirthForm;
  it('routes to the first incomplete partner before saving either birth', () => {
    expect(firstIncompletePartner(null, null)).toBe('a');
    expect(firstIncompletePartner(form, null)).toBe('b');
    expect(firstIncompletePartner({ ...form, year: '1990.5' }, form)).toBe('a');
    expect(firstIncompletePartner(form, { ...form, clockMinute: '60' })).toBe('b');
    expect(firstIncompletePartner(form, { ...form, unknownTime: true, clockMinute: '' })).toBeNull();
  });
  it('rejects truncatable inputs before formToBirthInfo can turn them into valid integers', () => {
    for (const fields of [
      { clockHour: '1.5' }, { clockHour: '2e1' }, { clockMinute: '5.5' }, { clockHour: '24' },
      { year: '1990.5' }, { year: '2e3' }, { month: '5.5' }, { day: '18.5' },
      { month: '2', day: '30' }, { clockMinute: '' },
    ]) expect(check({ ...form, ...fields })).toBe(false);
    expect(check(null)).toBe(false);
    expect(check(form)).toBe(true);
    expect(check({ ...form, timePrecision: 'shichen' })).toBe(true);
  });

  it('allows unknown time without relaxing birth date validation', () => {
    expect(check({ ...form, unknownTime: true, clockHour: '', clockMinute: '' })).toBe(true);
    expect(check({ ...form, unknownTime: true, clockHour: 'stale', clockMinute: '60' })).toBe(true);
    expect(check({ ...form, unknownTime: true, year: '1990.5' })).toBe(false);
    expect(check({ ...form, unknownTime: true, month: '2', day: '30' })).toBe(false);
  });
});
