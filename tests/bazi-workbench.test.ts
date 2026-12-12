import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import BaziPillars from '@/components/BaziPillars';
import BaziPeriods from '@/components/BaziPeriods';
import { BaziCurve, BaziElements } from '@/components/BaziAnalysis';
import { POST } from '@/app/api/bazi/route';
import { generateBaziChart } from '@/lib/bazi/algorithm';
import { buildBaziReviewNote } from '@/lib/bazi/review-note';
import {
  atYear, dateText, observationFields, observationInput, observationOf, readObservation, shiftObservation,
  timeText, validObservation, writeObservation, MAX_YEAR,
} from '@/lib/bazi/observation';

const sample = { year: 1990, month: 5, day: 18, hour: 5, gender: 'male' as const };
const target = { year: 2026, month: 5, day: 21, hour: 0, minute: 7 };
const chart = generateBaziChart({ ...sample, ...observationFields(target) });

describe('八字观察时刻', () => {
  it('preserves midnight and minutes across links, date pickers, API fields and the displayed chart', () => {
    const query = new URLSearchParams();
    writeObservation(query, target);
    expect(readObservation(query)).toEqual(target);
    expect(observationInput(dateText(target), timeText(target))).toEqual(target);
    expect(observationOf(chart.luck)).toEqual(target);
  });

  it('clamps an omitted legacy day, never an explicit invalid date', () => {
    const now = { ...target, day: 31 };
    expect(readObservation(new URLSearchParams('ty=2024&tm=2'), now)?.day).toBe(29);
    expect(readObservation(new URLSearchParams('ty=2025&tm=2'), now)?.day).toBe(28);
    expect(atYear({ ...now, year: 2024, month: 2, day: 29 }, 2025).day).toBe(28);
    expect(observationInput('2025-02-29', '09:00')).toBeNull();
    expect(observationInput('2024-02-29', '24:00')).toBeNull();
  });

  it.each(['ty=2025&tm=2&td=29', 'ty=2e3', 'th=18', 'tmi=0', 'th=24&tmi=00', 'tm=1.5', 'td=-1'])(
    'rejects %s', input => expect(readObservation(new URLSearchParams(input), target)).toBeNull(),
  );

  it('steps across year boundaries in observation time, not device time', () => {
    const midnight = { ...target, month: 1, day: 1 };
    const before = shiftObservation(midnight, -2);
    expect(before).toEqual({ year: 2025, month: 12, day: 31, hour: 22, minute: 7 });
    expect(shiftObservation(before, 2)).toEqual(midnight);
    expect(validObservation(shiftObservation({ ...before, year: MAX_YEAR }, 2))).toBe(false);
  });

  it('returns the full natal chart without repeating the reference lookup on time-only changes', async () => {
    const result = await POST(new Request('http://localhost/api/bazi?cases=skip', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...sample, ...observationFields(target) }),
    }));
    expect(result.status).toBe(200);
    const body = await result.json();
    expect(body).not.toHaveProperty('similarCases');
    expect(body.pillars).toEqual(chart.pillars);
    expect(observationOf(body.luck)).toEqual(target);
  });
});

describe('四柱联看', () => {
  it('时辰不详且可能换日时不把正午的时柱、十神或曲线冒充确定结果', () => {
    const pending = generateBaziChart({ ...sample, unknownTime: true, ...observationFields(target) });
    expect(pending.pillars[2].isApproximate).toBe(true);
    const table = renderToStaticMarkup(createElement(BaziPillars, {
      pillars: [...pending.pillars, ...pending.luck.auxiliaryPillars], unknownTime: true,
    }));
    expect(table).toContain('时辰不详');
    expect(table).not.toContain('title="' + pending.pillars[3].ganZhi + '"');
    expect(table).not.toContain('data-ten-god=');
    const elements = renderToStaticMarkup(createElement(BaziElements, { chart: pending }));
    expect(elements).toContain('日主待确认');
    expect(elements).not.toContain(pending.dayMaster.description);
    const periods = renderToStaticMarkup(createElement(BaziPeriods, { chart: pending, current: target, loading: false, select() {} }));
    expect(periods).not.toContain('data-ten-god=');
    expect(periods).not.toContain(pending.luck.currentDaYun!.startDate);
    expect(pending.luck.auxiliaryPillars.find(p => p.key === 'dayun')?.subLabel).toContain('暂排大运');
    expect(table).not.toContain(pending.luck.currentDaYun!.startDate);
    const curve = renderToStaticMarkup(createElement(BaziCurve, { chart: pending, loading: false, onSelect() {} }));
    expect(curve).not.toContain('<polyline');
    const note = buildBaziReviewNote(pending);
    expect(note).toContain('日主：待确认');
    expect(note).toContain('时柱待确认');
    expect(note).not.toContain('时柱' + pending.pillars[3].ganZhi);
    expect(note).not.toContain(pending.dayMaster.description);
    expect(note).not.toContain('补偏线索');
  });

  it('交节分钟只暂缓受影响的柱，交节后恢复完整解读', () => {
    const spring = { ...sample, year: 2024, month: 2, day: 4, hour: 8, clockHour: 16, ...observationFields(target) };
    const pending = generateBaziChart({ ...spring, clockMinute: 27 });
    const elements = renderToStaticMarkup(createElement(BaziElements, { chart: pending }));
    expect(elements).toContain(pending.dayMaster.stem + pending.dayMaster.element + '日主');
    expect(elements).toContain('月令待确认');
    expect(elements).not.toContain('月令本气');
    expect(buildBaziReviewNote(pending)).toContain('交运时间待确认');
    const after = generateBaziChart({ ...spring, clockMinute: 28 });
    expect(renderToStaticMarkup(createElement(BaziElements, { chart: after }))).toContain('月令本气');
    expect(buildBaziReviewNote(after)).not.toContain('月柱待确认');
  });

  it('aligns all nine pillars by qi, leaving a gap between the two 午 stems', () => {
    const pillars = [...chart.pillars, ...chart.luck.auxiliaryPillars];
    expect(pillars).toHaveLength(9);
    expect(pillars.every(item => !!item.lifeStage && item.lifeStage !== '—')).toBe(true);
    const noon = pillars.filter(item => item.branch === '午');
    expect(noon.length).toBeGreaterThan(1);
    expect(noon.every(item => item.lifeStage === '绝')).toBe(true);
    const html = renderToStaticMarkup(createElement(BaziPillars, { pillars }));
    const rows = html.split('class="bazi-hidden-rows"')[1].split('</tbody>')[0].split('<tr>').slice(1);
    expect(rows).toHaveLength(3);
    for (const row of rows) expect(row.split('<td>')).toHaveLength(10);
    expect(rows[0].split('</td>')[0]).toContain('<b>丁</b>');
    expect(rows[1].split('</td>')[0]).toContain('aria-label="无"');
    expect(rows[2].split('</td>')[0]).toContain('<b>己</b>');
  });

  it('shows the actual selected day and never substitutes a neighboring annual note', () => {
    const html = renderToStaticMarkup(createElement(BaziPeriods, { chart, current: target, loading: false, select() {} }));
    expect(html).toContain('5月21日');
    expect(html).toContain('6月15日');
    expect(buildBaziReviewNote(chart)).toContain('流年：2026流年');
    const withoutNote = { ...chart, luck: { ...chart.luck, annualNotes: chart.luck.annualNotes.filter(note => note.id !== 'annual-2026') } };
    expect(buildBaziReviewNote(withoutNote)).toContain('未生成2026年的专项提示');
  });
});
