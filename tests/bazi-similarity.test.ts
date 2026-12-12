import { describe, expect, it } from 'vitest';
import { generateBaziChart } from '@/lib/bazi/algorithm';
import { parseBaziBirthInfo } from '@/lib/bazi/request';
import {
  findSimilarBaziReferences,
  getBaziSimilarityCoverage,
} from '@/lib/references/bazi-similarity';
import {
  PUBLISHED_REFERENCES,
  famousReferenceToBirthInfo,
  getFamousReference,
  validateFamousReferences,
} from '@/lib/references';

describe('bazi similar references', () => {
  it('returns an exact known reference at the top without false decimals', () => {
    const jobs = getFamousReference('steve-jobs')!;
    const info = famousReferenceToBirthInfo(jobs);
    const chart = generateBaziChart({ ...info, referenceId: undefined, referenceRevision: undefined });
    const [match] = findSimilarBaziReferences(chart, { references: [jobs] });

    expect(match).toMatchObject({ referenceId: 'steve-jobs', score: 100, scope: 'three-pillars' });
    expect(match.warning).toContain('时辰交界');
  });

  it('excludes the current reference and sorts scores descending', () => {
    const jobs = getFamousReference('steve-jobs')!;
    const chart = generateBaziChart(famousReferenceToBirthInfo(jobs));
    const matches = findSimilarBaziReferences(chart, { limit: 5 });

    expect(matches).toHaveLength(5);
    expect(matches.some(match => match.referenceId === jobs.id)).toBe(false);
    expect(matches.map(match => match.score)).toEqual([...matches.map(match => match.score)].sort((a, b) => b - a));
    expect(matches.every(match => match.reasons.length > 0)).toBe(true);
    expect(matches.every(match => match.differences.length > 0)).toBe(true);
  });

  it('supports explicit day-master and day-pillar matching modes', () => {
    const jobs = getFamousReference('steve-jobs')!;
    const chart = generateBaziChart({ ...famousReferenceToBirthInfo(jobs), referenceId: undefined });
    const limit = PUBLISHED_REFERENCES.length;
    const dayMasterMatches = findSimilarBaziReferences(chart, { mode: 'day-master', limit });
    const dayPillarMatches = findSimilarBaziReferences(chart, { mode: 'day-pillar', limit });

    expect(dayMasterMatches.length).toBeGreaterThan(0);
    expect(dayPillarMatches.some(match => match.referenceId === jobs.id)).toBe(true);
    expect(dayMasterMatches.every(match => match.candidatePillars[2].ganZhi[0] === chart.pillars[2].stem)).toBe(true);
    expect(dayPillarMatches.every(match => match.candidatePillars[2].ganZhi === chart.pillars[2].ganZhi)).toBe(true);
  });

  it('reports four-pillar and provisional three-pillar coverage separately', () => {
    const musk = getFamousReference('elon-musk')!;
    const chart = generateBaziChart({ ...famousReferenceToBirthInfo(musk), referenceId: undefined });
    const coverage = getBaziSimilarityCoverage(chart);

    expect(coverage.total).toBe(PUBLISHED_REFERENCES.length);
    expect(coverage.fourPillars).toBeGreaterThan(0);
    expect(coverage.deferred).toBeGreaterThan(0);
    expect(coverage.matching + coverage.deferred).toBe(coverage.total);
    expect(coverage.threePillars + coverage.fourPillars).toBe(coverage.matching);
  });

  it('downgrades unknown and rounded birth times to three-pillar comparison', () => {
    const jobs = getFamousReference('steve-jobs')!;
    const chart = generateBaziChart({ ...famousReferenceToBirthInfo(jobs), referenceId: undefined });
    const references = [getFamousReference('tu-youyou')!, getFamousReference('yao-ming')!];
    const matches = findSimilarBaziReferences(chart, { references, limit: 2 });

    expect(matches).toHaveLength(2);
    expect(matches.every(match => match.scope === 'three-pillars')).toBe(true);
    expect(matches.every(match => match.warning?.includes('三柱') || match.warning?.includes('时柱'))).toBe(true);
  });

  it('publishes a broader historical and international reference pool', () => {
    expect(PUBLISHED_REFERENCES.length).toBeGreaterThanOrEqual(29);
    expect(PUBLISHED_REFERENCES.some(reference => reference.birth.localDate.startsWith('18'))).toBe(true);
    expect(new Set(PUBLISHED_REFERENCES.map(reference => reference.birth.place.countryCode)).size).toBeGreaterThanOrEqual(8);
    expect(validateFamousReferences()).toEqual([]);
  });

  it('rejects impossible reference dates and accepts supported nineteenth-century dates', () => {
    const jobs = getFamousReference('steve-jobs')!;
    const invalid = { ...jobs, id: 'invalid-date', birth: { ...jobs.birth, localDate: '1955-02-31' } };
    expect(validateFamousReferences([invalid])).toContain('invalid-date@1 无效公历日期：1955-02-31');

    const parsed = parseBaziBirthInfo({ year: 1879, month: 3, day: 14, hour: 0, unknownTime: true, gender: 'male' });
    expect(parsed).toHaveProperty('birthInfo.year', 1879);
  });
});
