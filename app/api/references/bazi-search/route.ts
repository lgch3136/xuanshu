import { NextResponse } from 'next/server';
import { readBoundedJson } from '@/lib/ai/request-guard';
import { generateBaziChart } from '@/lib/bazi/algorithm';
import { parseBaziBirthInfo } from '@/lib/bazi/request';
import { famousReferenceToBirthInfo, getFamousReference } from '@/lib/references';
import {
  searchBaziReferences,
  type BaziSimilarityMode,
} from '@/lib/references/bazi-similarity';
import type { BaziReferenceSearchResponse } from '@/lib/references/search-types';

const MODES = new Set<BaziSimilarityMode>(['overall', 'day-master', 'day-pillar', 'month-branch']);

export async function POST(request: Request) {
  try {
    const decoded = await readBoundedJson(request, 16_000);
    if (!decoded.ok) return decoded.error;
    const source = decoded.value && typeof decoded.value === 'object' && !Array.isArray(decoded.value)
      ? decoded.value as Record<string, unknown>
      : {};
    const reference = typeof source.referenceId === 'string' && typeof source.referenceRevision === 'number'
      ? getFamousReference(source.referenceId, source.referenceRevision) : undefined;
    if (!reference && (source.referenceId !== undefined || source.referenceRevision !== undefined)) {
      return NextResponse.json({ error: '命例资料或版本不可用，请重新选择。' }, { status: 400 });
    }
    const parsed = parseBaziBirthInfo(reference ? famousReferenceToBirthInfo(reference) : source);
    if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    if (parsed.birthInfo.sourceTimePrecision === 'unknown' && !parsed.birthInfo.unknownTime) {
      return NextResponse.json({ error: '时辰未知，请按日期检索。' }, { status: 400 });
    }
    const requestedMode = typeof source.mode === 'string' ? source.mode : 'overall';
    const mode: BaziSimilarityMode = MODES.has(requestedMode as BaziSimilarityMode)
      ? requestedMode as BaziSimilarityMode
      : 'overall';
    const chart = generateBaziChart(parsed.birthInfo);
    const { coverage, matches } = searchBaziReferences(chart, { mode, limit: 6 });
    const response: BaziReferenceSearchResponse = {
      mode,
      coverage,
      target: {
        pillars: chart.pillars.filter(pillar => !chart.birthInfo.unknownTime || pillar.key !== 'time').map(pillar => ({
          key: pillar.key,
          label: pillar.label,
          isApproximate: pillar.isApproximate,
          ganZhi: pillar.ganZhi,
          tenGodStem: pillar.tenGodStem,
          tenGodBranch: pillar.tenGodBranch,
        })),
        dayMaster: {
          stem: chart.dayMaster.stem,
          element: chart.dayMaster.element,
          title: chart.dayMaster.title,
        },
        monthCommand: {
          branch: chart.structureEvidence.monthCommand.branch,
          mainTenGod: chart.structureEvidence.monthCommand.mainTenGod,
          season: chart.structureEvidence.monthCommand.season,
        },
        elements: chart.elements.map(item => ({ name: item.name, percent: item.percent })),
        unknownTime: Boolean(chart.birthInfo.unknownTime),
      },
      matches,
    };
    return NextResponse.json(response);
  } catch {
    return NextResponse.json({ error: '命例检索暂时不可用，请稍后重试。' }, { status: 500 });
  }
}
