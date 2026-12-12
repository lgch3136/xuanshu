import { describe, expect, it } from 'vitest';
import { POST as postBazi } from '@/app/api/bazi/route';
import { POST as postZiwei } from '@/app/api/generate/route';
import { parseBaziBirthInfo } from '@/lib/bazi/request';
import { generateChart } from '@/lib/ziwei/algorithm';
import { parseZiweiBirthInfo } from '@/lib/ziwei/request';

const birth = { year: 1990, month: 5, day: 18, hour: 8, gender: 'male' as const };

describe.each([
  ['bazi', parseBaziBirthInfo],
  ['ziwei', parseZiweiBirthInfo],
] as const)('%s birth request validation', (_name, parse) => {
  it.each([
    { clockHour: '16', clockMinute: '05' },
    { clockHour: 16.5, clockMinute: 5.5 },
    { clockHour: null, clockMinute: null },
    { clockHour: 16 },
    { longitude: '104.07' },
    { longitude: Number.NaN },
    { utcOffsetMinutes: '480' },
    { unknownTime: 'false' },
    { solarTermYear: '1990', solarTermMonth: '5', solarTermDay: '18', solarTermHour: '16', solarTermMinute: '5' },
  ])('rejects explicitly malformed time data: %j', fields => {
    expect(parse({ ...birth, ...fields })).toHaveProperty('error');
  });

  it.each([
    { clockHour: 1, clockMinute: 5, longitude: 104.07, date: [1990, 5, 18], adjustedHour: 0, adjustedMinute: 1, index: 0 },
    { clockHour: 0, clockMinute: 5, longitude: 104.07, date: [1990, 5, 17], adjustedHour: 23, adjustedMinute: 1, index: 12 },
    { clockHour: 23, clockMinute: 59, longitude: 135, date: [1990, 5, 19], adjustedHour: 0, adjustedMinute: 59, index: 0 },
    { clockHour: 16, clockMinute: 5, longitude: -74, utcOffsetMinutes: -300, date: [1990, 5, 18], adjustedHour: 16, adjustedMinute: 9, index: 8 },
  ])('derives the hour index and corrected date from the same clock: %j', sample => {
    const parsed = parse({ ...birth, hour: 1, ...sample });
    expect(parsed).toMatchObject({
      birthInfo: {
        year: birth.year,
        month: birth.month,
        day: birth.day,
        hour: sample.index,
        clockHour: sample.clockHour,
        clockMinute: sample.clockMinute,
        localMeanSolarYear: sample.date[0],
        localMeanSolarMonth: sample.date[1],
        localMeanSolarDay: sample.date[2],
        localMeanSolarHour: sample.adjustedHour,
        localMeanSolarMinute: sample.adjustedMinute,
      },
    });
  });

  it('preserves branch-only legacy requests and ignores clocks for explicitly unknown time', () => {
    expect(parse(birth)).toMatchObject({ birthInfo: { hour: 8 } });
    expect(parse({ ...birth, unknownTime: true, clockHour: 'stale', clockMinute: null })).toMatchObject({
      birthInfo: { hour: 0, unknownTime: true, clockHour: undefined, clockMinute: undefined },
    });
  });
});

describe('bazi observation request validation', () => {
  it.each(['targetYear', 'targetMonth', 'targetDay', 'targetHour', 'targetMinute'])('does not silently default malformed %s', field => {
    for (const invalid of ['5', null, 1.5, Number.NaN]) {
      expect(parseBaziBirthInfo({ ...birth, [field]: invalid })).toHaveProperty('error');
    }
  });
});

describe('birth chart APIs', () => {
  it.each([['bazi', postBazi], ['generate', postZiwei]] as const)('%s returns 400 for a malformed exact birth clock', async (path, post) => {
    const response = await post(new Request(`http://localhost/api/${path}`, {
      method: 'POST',
      body: JSON.stringify({ ...birth, clockHour: '16', clockMinute: '05' }),
    }));
    expect(response.status).toBe(400);
  });

  it('generates the same Ziwei natal palaces as the corrected late-rat-hour input', async () => {
    const response = await postZiwei(new Request('http://localhost/api/generate', {
      method: 'POST',
      body: JSON.stringify({ ...birth, clockHour: 0, clockMinute: 5, longitude: 104.07 }),
    }));
    expect(response.status).toBe(200);
    const chart = await response.json();
    const expected = generateChart({ ...birth, day: 17, hour: 12 });
    expect(chart.palaces).toEqual(expected.palaces);
  });
});
