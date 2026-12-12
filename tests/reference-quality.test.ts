import { describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/references/bazi-search/route';
import { generateBaziChart } from '@/lib/bazi/algorithm';
import * as registry from '@/lib/references';
import { famousReferenceToBirthInfo, isPublishableReference, type FamousReference } from '@/lib/references';
import { searchBaziReferences } from '@/lib/references/bazi-similarity';

function fixture(date = '1990-01-15', time?: string): FamousReference {
  return {
    id: 'synthetic', revision: 1, name: '测试命例', gender: 'male', aliases: [], categories: [], description: '合成测试',
    birth: {
      localDate: date, precision: time ? 'minute' : 'unknown',
      localTime: time, recordedUtcOffsetMinutes: time ? -360 : undefined,
      timeZone: 'America/Chicago',
      place: { label: '测试地点', countryCode: 'US', latitude: 42, longitude: -88 },
    },
    evidence: [{
      fields: time ? ['date', 'place', 'gender', 'time'] : ['date', 'place', 'gender'],
      kind: 'reliable_biography', title: '合成样本', publisher: '测试',
      url: 'https://example.invalid/test', citationNote: '仅用于测试',
    }],
    editorial: { status: time ? 'verified' : 'date-only', reviewedAt: '2026-01-01' },
  };
}

function asTarget(ref: FamousReference) {
  return generateBaziChart({ ...famousReferenceToBirthInfo(ref), referenceId: undefined, targetYear: 2026 });
}

describe('reference evidence and uncertainty', () => {
  it('uses the recorded hours in the published pool only when the target also has a stable hour', () => {
    const ids = [
      'werner-heisenberg', 'ella-fitzgerald', 'pier-paolo-pasolini', 'marilyn-monroe',
      'simone-veil', 'sally-ride', 'ayrton-senna', 'elon-musk',
    ];
    const limit = registry.PUBLISHED_REFERENCES.length;
    const timed = searchBaziReferences(asTarget(fixture(undefined, '12:00')), { limit });
    const untimed = searchBaziReferences(asTarget(fixture()), { limit });
    expect(timed.coverage.fourPillars).toBeGreaterThanOrEqual(ids.length);
    expect(untimed.coverage.fourPillars).toBe(0);
    for (const id of ids) {
      const full = timed.matches.find(match => match.referenceId === id);
      const partial = untimed.matches.find(match => match.referenceId === id);
      expect(full?.scope, id).toBe('four-pillars');
      expect(full?.candidatePillars[3]?.key, id).toBe('time');
      expect(partial?.scope, id).toBe('three-pillars');
      expect(partial?.candidatePillars, id).toHaveLength(3);
    }
  });

  it('restores the curated record by version even when a plain form would produce a different chart', async () => {
    const ref = fixture(undefined, '18:55');
    const get = vi.spyOn(registry, 'getFamousReference').mockReturnValueOnce(ref);
    try {
      const response = await POST(new Request('http://localhost/api/references/bazi-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ referenceId: ref.id, referenceRevision: ref.revision, year: 2001 }),
      }));
      expect(response.status).toBe(200);
      expect(get).toHaveBeenCalledWith('synthetic', 1);
      const { target } = await response.json();
      expect(target.pillars.map((p: { ganZhi: string }) => p.ganZhi)).toEqual(asTarget(ref).pillars.map(p => p.ganZhi));
      const self = generateBaziChart(famousReferenceToBirthInfo(ref));
      expect(searchBaziReferences(self, { references: [ref] }).matches).toEqual([]);
    } finally {
      get.mockRestore();
    }
  });

  it('rejects unsupported dates, mixed evidence with only a reconstructed time, and offset conflicts', () => {
    const rumor = fixture();
    rumor.evidence[0].kind = 'internet_rumor';
    const mixed = fixture(undefined, '12:00');
    mixed.evidence[0].fields = ['date', 'place', 'gender'];
    mixed.evidence.push({ ...mixed.evidence[0], fields: ['time'], kind: 'rectification' });
    const summer = fixture('1990-07-15', '12:00');
    const conflicted = fixture();
    conflicted.editorial.status = 'conflicted';
    const references = [rumor, mixed, summer, conflicted];
    expect(references.some(isPublishableReference)).toBe(false);
    expect(searchBaziReferences(asTarget(fixture()), { references }).coverage.total).toBe(0);
    summer.birth.recordedUtcOffsetMinutes = -300;
    expect(isPublishableReference(summer)).toBe(true);
    mixed.evidence[1].kind = 'official_record';
    expect(isPublishableReference(mixed)).toBe(true);
  });

  it('uses the historical local offset for noon without fabricating a birth clock', () => {
    const unknown = fixture();
    const info = famousReferenceToBirthInfo(unknown);
    expect(info).toMatchObject({ unknownTime: true, utcOffsetMinutes: -360 });
    expect(info.clockHour).toBeUndefined();
    expect(info.solarTermHour).toBeUndefined();
    expect(famousReferenceToBirthInfo(fixture('1990-07-15')).utcOffsetMinutes).toBe(-300);
    const noon = asTarget(fixture(undefined, '12:00'));
    expect(asTarget(unknown).pillars[2].ganZhi).toBe(noon.pillars[2].ganZhi);
    const result = searchBaziReferences(noon, { references: [unknown], mode: 'day-pillar' });
    expect(result.matches[0]).toMatchObject({ level: 'moderate', scope: 'three-pillars' });
    expect(result.matches[0].reasons.join()).toContain('暂排日柱');
    expect(result.matches[0].warning).toContain('日界');
  });

  it('defers a local day straddling a Beijing next-day solar term on either side of comparison', () => {
    const edge = fixture('2023-02-03');
    const stable = fixture();
    const candidate = searchBaziReferences(asTarget(stable), { references: [edge] });
    expect(candidate.coverage).toMatchObject({ total: 1, deferred: 1, matching: 0 });
    const target = searchBaziReferences(asTarget(edge), { references: [stable] });
    expect(target.coverage.targetWarning).toContain('节气');
    expect(target.matches).toEqual([]);
  });

  it('places a strong confirmed comparison ahead of a normalized three-pillar maximum', () => {
    const full = { ...fixture(undefined, '14:00'), id: 'full' };
    const partial = { ...fixture(), id: 'partial' };
    const target = asTarget(fixture(undefined, '12:00'));
    const { matches } = searchBaziReferences(target, { references: [partial, full] });
    expect(matches[0]).toMatchObject({ referenceId: 'full', scope: 'four-pillars', level: 'high' });
    expect(matches[1]).toMatchObject({ referenceId: 'partial', scope: 'three-pillars', level: 'moderate', score: 100 });
    expect(matches[0].differences.join()).toContain('时柱');
  });

  it('marks hour precision and late-rat boundaries as provisional on otherwise matching charts', () => {
    const target = asTarget(fixture(undefined, '12:00'));
    const coarse = fixture(undefined, '12:00');
    coarse.birth.precision = 'hour';
    const late = { ...fixture(undefined, '22:50'), id: 'late' };
    const { matches } = searchBaziReferences(target, { references: [coarse, late] });
    expect(matches).toHaveLength(2);
    expect(matches.every(m => m.scope === 'three-pillars' && m.level !== 'high')).toBe(true);
    expect(matches.find(m => m.referenceId === 'late')?.warning).toContain('换日');
  });

  it('aligns element fit with chart weights and does not count month main qi twice', () => {
    const left = asTarget(fixture(undefined, '12:00'));
    const other = fixture('1995-01-20', '12:00');
    const right = asTarget(other);
    const [match] = searchBaziReferences(left, { references: [other] }).matches;
    expect(match.scope).toBe('four-pillars');
    const vector = (chart: typeof left) => {
      const sum = chart.elements.reduce((acc, item) => acc + item.count, 0);
      return chart.elements.map(item => item.count / sum);
    };
    const distance = vector(left).reduce((sum, value, index) => sum + Math.abs(value - vector(right)[index]), 0);
    expect(match.breakdown.elementFit).toBe(Math.round((1 - distance / 2) * 100));
    const same = fixture(undefined, '12:00');
    const modified = { ...left, pillars: left.pillars.map(p => p.key === 'month' ? { ...p, tenGodBranch: '测试' } : p) };
    expect(searchBaziReferences(modified, { references: [same] }).matches[0].breakdown.tenGodFit).toBe(100);
  });
});
