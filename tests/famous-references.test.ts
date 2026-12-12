import { describe, expect, it } from 'vitest';
import {
  FAMOUS_REFERENCES,
  canonicalizeFamousReference,
  famousReferenceToBirthInfo,
  getFamousReference,
  validateFamousReferences,
} from '@/lib/references';

describe('famous reference provenance', () => {
  it('keeps the published dataset internally valid and uniquely versioned', () => {
    expect(validateFamousReferences()).toEqual([]);
    expect(new Set(FAMOUS_REFERENCES.map(item => `${item.id}@${item.revision}`)).size).toBe(FAMOUS_REFERENCES.length);
  });

  it.each([
    ['werner-heisenberg', 'Heisenberg,_Werner', '1901-12-05T16:45+01:00', 'Europe/Berlin', 16, 25],
    ['ella-fitzgerald', 'Fitzgerald,_Ella', '1917-04-25T12:30-05:00', 'America/New_York', 12, 24],
    ['pier-paolo-pasolini', 'Pasolini,_Pier_Paolo', '1922-03-05T06:30+01:00', 'Europe/Rome', 6, 15],
    ['marilyn-monroe', 'Monroe,_Marilyn', '1926-06-01T09:30-08:00', 'America/Los_Angeles', 9, 37],
    ['simone-veil', 'Veil,_Simone', '1927-07-13T08:15+01:00', 'Europe/Paris', 7, 44],
    ['sally-ride', 'Ride,_Sally', '1951-05-26T08:11-07:00', 'America/Los_Angeles', 7, 18],
    ['ayrton-senna', 'Senna,_Ayrton', '1960-03-21T02:35-03:00', 'America/Sao_Paulo', 2, 29],
  ] as const)('checks the historical clock and separate date evidence for %s', (id, page, civil, timeZone, hour, minute) => {
    const ref = getFamousReference(id)!;
    expect(ref.birth).toMatchObject({
      localDate: civil.slice(0, 10), localTime: civil.slice(11, 16), precision: 'minute', timeZone,
    });
    const canonical = canonicalizeFamousReference(ref);
    expect(canonical.utcInstant).toBe(new Date(civil).toISOString());
    expect(canonical.localMeanSolar).toMatchObject({ hour, minute });

    const clocks = ref.evidence.filter(item => item.fields.includes('time'));
    expect(clocks).toHaveLength(1);
    const source = clocks[0];
    expect(decodeURIComponent(source.url)).toBe(`https://www.astro.com/astro-databank/${page}`);
    expect(source.citationNote).toContain('Rodden AA');
    expect(source.citationNote).toContain(ref.birth.localTime);
    expect(source.citationNote).toContain(`UTC${civil.slice(-6)}`);
    expect(ref.evidence.some(item => item.kind === 'reliable_date_only'
      && item.fields.includes('date') && item.fields.includes('place')
      && new URL(item.url).hostname !== new URL(source.url).hostname)).toBe(true);
  });

  it('normalizes Steve Jobs without treating San Francisco clock time as Beijing time', () => {
    const reference = getFamousReference('steve-jobs')!;
    const canonical = canonicalizeFamousReference(reference);
    expect(canonical.utcInstant).toBe('1955-02-25T03:15:00.000Z');
    expect(canonical.localMeanSolar).toMatchObject({ year: 1955, month: 2, day: 24, hour: 19, minute: 5 });
    expect(canonical.ziweiHourIndex).toBe(10);
    expect(canonical.beijingCivil).toMatchObject({ year: 1955, month: 2, day: 25, hour: 11, minute: 15 });
  });

  it('keeps rounded biography time visibly uncertain', () => {
    const yao = getFamousReference('yao-ming')!;
    expect(yao.birth.precision).toBe('rounded');
    expect(yao.evidence[0].citationNote).toContain('约时');
    expect(famousReferenceToBirthInfo(yao).sourceTimePrecision).toBe('rounded');
  });

  it('does not leak a placeholder clock into date-only cases', () => {
    const info = famousReferenceToBirthInfo(getFamousReference('faye-wong')!);
    expect(info.unknownTime).toBe(true);
    expect(info.clockHour).toBeUndefined();
    expect(info.clockMinute).toBeUndefined();
    expect(info.localMeanSolarHour).toBeUndefined();
    expect(info.solarTermHour).toBeUndefined();
  });

  it('derives the late-rat index instead of accepting a handwritten branch index', () => {
    const jobs = getFamousReference('steve-jobs')!;
    const late = {
      ...jobs,
      id: 'late-rat-test',
      birth: { ...jobs.birth, localTime: '23:40', place: { ...jobs.birth.place, longitude: -120 } },
    };
    expect(canonicalizeFamousReference(late).ziweiHourIndex).toBe(12);
  });
});
