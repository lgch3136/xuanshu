import { describe, expect, it, vi } from 'vitest';
import { POST as searchBaziReferences } from '@/app/api/references/bazi-search/route';
import * as references from '@/lib/references/famous';

function request(body: Record<string, unknown>) {
  return new Request('http://localhost/api/references/bazi-search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('bazi reference search api', () => {
  it('omits the placeholder hour and reports filtered coverage before the result cap', async () => {
    const response = await searchBaziReferences(request({
      year: 1990, month: 5, day: 18, hour: 0, unknownTime: true, gender: 'female',
    }));
    const { target, coverage, matches } = await response.json();
    expect(response.status).toBe(200);
    expect(target.pillars.map((p: { key: string }) => p.key)).toEqual(['year', 'month', 'day']);
    expect(coverage.total).toBe(references.PUBLISHED_REFERENCES.length);
    expect(coverage.matching + coverage.deferred).toBe(coverage.total);
    expect(coverage.fourPillars).toBe(0);
    expect(coverage.matching).toBe(coverage.threePillars);
    expect(coverage.matching).toBeGreaterThan(matches.length);
    expect(coverage.targetWarning).toContain('时辰未知');
    expect(matches).toHaveLength(6);
  });

  it('returns no fallback matches when the only candidate has a different day pillar', async () => {
    const other = references.getFamousReference('steve-jobs')!;
    const pool = vi.spyOn(references, 'PUBLISHED_REFERENCES', 'get').mockReturnValue([other]);
    try {
      const response = await searchBaziReferences(request({
        year: 1987, month: 7, day: 10, hour: 8, clockHour: 15, clockMinute: 37,
        longitude: 126.75, gender: 'male', mode: 'day-pillar',
      }));
      const { coverage, matches } = await response.json();
      expect(response.status).toBe(200);
      expect(coverage).toMatchObject({ total: 1, deferred: 0, matching: 0, fourPillars: 0, threePillars: 0 });
      expect(matches).toEqual([]);
    } finally {
      pool.mockRestore();
    }
  });

  it('never falls back to bare form fields when a reference version is unavailable', async () => {
    const response = await searchBaziReferences(request({
      referenceId: 'synthetic-unavailable', referenceRevision: 99,
      year: 1990, month: 1, day: 10, hour: 0, unknownTime: true, gender: 'male',
    }));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toContain('版本');
  });

  it('returns a compact comparison report for an entered birth time', async () => {
    const response = await searchBaziReferences(request({
      year: 1987,
      month: 7,
      day: 10,
      hour: 8,
      clockHour: 15,
      clockMinute: 37,
      longitude: 126.75,
      gender: 'male',
      mode: 'overall',
    }));
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data).toMatchObject({
      mode: 'overall',
      target: { unknownTime: false },
      coverage: { total: references.PUBLISHED_REFERENCES.length },
    });
    const { matching, deferred, total, threePillars, fourPillars } = data.coverage;
    expect(matching + deferred).toBe(total);
    expect(threePillars + fourPillars).toBe(matching);
    expect(fourPillars).toBeGreaterThan(0);
    expect(data.target.pillars).toHaveLength(4);
    expect(data.matches.length).toBeGreaterThan(0);
    expect(data.matches[0]).toHaveProperty('differences');
  });

  it('validates the birth date before running the comparison', async () => {
    const response = await searchBaziReferences(request({
      year: 1987,
      month: 2,
      day: 31,
      hour: 0,
      unknownTime: true,
      gender: 'male',
      mode: 'day-pillar',
    }));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: '出生信息超出支持范围' });
  });
});
