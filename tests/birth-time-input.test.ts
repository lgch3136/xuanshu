import { describe, expect, it } from 'vitest';
import type { BirthFormState } from '@/components/BirthForm';
import { changeBirthCalendar, selectBirthBranch, withBirthLocation } from '@/lib/shared/birth-time-input';
import { calcTrueSolarBranch } from '@/lib/ziwei/share';
import { todayAlmanac } from '@/lib/shared/almanac';

const form: BirthFormState = {
  name: '', year: '2000', month: '2', day: '29', gender: 'female', unknownTime: false,
  province: '', city: '', longitude: 120, clockHour: '17', clockMinute: '05', timePrecision: 'clock',
};

describe('birth time input', () => {
  it.each([75.8, 87.6, 118.8, 120, 134.3])('preserves all twelve selected local branches after moving to %s', longitude => {
    const place = { province: '甲', city: '乙', longitude };
    for (let index = 0; index < 12; index++) {
      const moved = withBirthLocation(selectBirthBranch(form, index), place);
      expect(moved.timePrecision).toBe('shichen');
      expect(calcTrueSolarBranch(Number(moved.clockHour), Number(moved.clockMinute), longitude)).toBe(index);
      expect(moved).toEqual(selectBirthBranch(withBirthLocation(form, place), index));
    }
    expect(withBirthLocation(form, place)).toEqual({ ...form, ...place });
  });

  it('does not silently change a date when the month or leap year changes', () => {
    expect(changeBirthCalendar(form, 'year', '2001').day).toBe('');
    expect(changeBirthCalendar(form, 'year', '200').day).toBe('29');
    expect(changeBirthCalendar({ ...form, month: '3', day: '31' }, 'month', '4').day).toBe('');
  });
});

describe('almanac', () => {
  it('rolls over at midnight in Beijing, independent of the host timezone', () => {
    expect(todayAlmanac(new Date('2026-12-11T15:59:59Z')).date).toBe('2026-12-11');
    expect(todayAlmanac(new Date('2026-12-11T16:00:00Z'))).toMatchObject({
      date: '2026-12-12', nextTerm: '冬至', lunarDate: '丙午年 冬月初四', dayPillar: '庚申',
    });
    expect(todayAlmanac(new Date('2026-12-22T10:00:00Z'))).toMatchObject({ term: '冬至', nextTerm: '小寒' });
  });
});
