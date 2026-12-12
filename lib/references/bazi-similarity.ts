import { generateBaziChart } from '@/lib/bazi/algorithm';
import type { BaziChart, BaziPillar, BaziSimilarCase, ElementName } from '@/lib/bazi/types';
import {
  PUBLISHED_REFERENCES,
  famousReferenceToBirthInfo,
  isPublishableReference,
  type FamousReference,
} from './famous';

const referenceChartCache = new WeakMap<FamousReference, BaziChart>();
const TIME_BOUNDARY_MARGIN_MINUTES = 10;

interface SimilarityOptions {
  limit?: number;
  references?: FamousReference[];
  mode?: BaziSimilarityMode;
}

export type BaziSimilarityMode = 'overall' | 'day-master' | 'day-pillar' | 'month-branch';

export interface BaziSimilarityCoverage {
  total: number;
  fourPillars: number;
  threePillars: number;
  deferred: number;
  matching: number;
  targetWarning?: string;
}

function referenceChart(reference: FamousReference) {
  const cached = referenceChartCache.get(reference);
  if (cached) return cached;
  const chart = generateBaziChart(famousReferenceToBirthInfo(reference));
  referenceChartCache.set(reference, chart);
  return chart;
}

function minutesFromTimeBoundary(chart: BaziChart) {
  const hour = chart.birthInfo.localMeanSolarHour ?? chart.birthInfo.clockHour;
  const minute = chart.birthInfo.localMeanSolarMinute ?? chart.birthInfo.clockMinute;
  if (hour === undefined || minute === undefined) return undefined;
  const total = hour * 60 + minute;
  const boundaries = Array.from({ length: 12 }, (_, index) => 60 + index * 120);
  return Math.min(...boundaries.map(boundary => {
    const direct = Math.abs(total - boundary);
    return Math.min(direct, 1440 - direct);
  }));
}

function boundarySensitiveTime(chart: BaziChart) {
  const distance = minutesFromTimeBoundary(chart);
  return distance !== undefined && distance <= TIME_BOUNDARY_MARGIN_MINUTES;
}

function comparableTime(chart: BaziChart) {
  const { unknownTime, sourceTimePrecision, clockHour, clockMinute } = chart.birthInfo;
  return !unknownTime && !chart.pillars[3]?.isApproximate
    && clockHour !== undefined && clockMinute !== undefined
    && (sourceTimePrecision === undefined || sourceTimePrecision === 'minute')
    && !boundarySensitiveTime(chart);
}

function crossesTerm(chart: BaziChart) {
  return chart.pillars.slice(0, 2).some(pillar => pillar.isApproximate);
}

function addElement(vector: Record<ElementName, number>, element: ElementName, value: number) {
  vector[element] += value;
}

function elementVector(chart: BaziChart, pillarCount: number) {
  const vector: Record<ElementName, number> = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
  chart.pillars.slice(0, pillarCount).forEach(pillar => {
    // Same units as scoreElements, recalculated for just the mutually comparable pillars.
    addElement(vector, pillar.stemElement, 1.2);
    addElement(vector, pillar.branchElement, 1);
    pillar.hiddenStemProfiles.forEach(item => addElement(vector, item.element, item.weight));
  });
  const total = Object.values(vector).reduce((sum, value) => sum + value, 0) || 1;
  return Object.fromEntries(
    Object.entries(vector).map(([element, value]) => [element, value / total]),
  ) as Record<ElementName, number>;
}

function elementSimilarity(target: BaziChart, candidate: BaziChart, pillarCount: number) {
  const targetVector = elementVector(target, pillarCount);
  const candidateVector = elementVector(candidate, pillarCount);
  const distance = (Object.keys(targetVector) as ElementName[])
    .reduce((sum, element) => sum + Math.abs(targetVector[element] - candidateVector[element]), 0);
  return Math.max(0, 1 - distance / 2);
}

function pillarScore(target: BaziPillar, candidate: BaziPillar, kind: BaziPillar['key']) {
  if (kind === 'year') {
    if (target.ganZhi === candidate.ganZhi) return 8;
    return (target.branch === candidate.branch ? 4 : 0) + (target.stem === candidate.stem ? 2 : 0);
  }
  if (kind === 'month') {
    if (target.ganZhi === candidate.ganZhi) return 18;
    return (target.branch === candidate.branch ? 12 : 0) + (target.stem === candidate.stem ? 4 : 0);
  }
  if (kind === 'day') {
    if (target.ganZhi === candidate.ganZhi) return 28;
    return (target.stem === candidate.stem ? 14 : 0)
      + (target.branch === candidate.branch ? 8 : 0)
      + (target.stemElement === candidate.stemElement ? 4 : 0);
  }
  if (target.ganZhi === candidate.ganZhi) return 10;
  return (target.stem === candidate.stem ? 4 : 0) + (target.branch === candidate.branch ? 3 : 0);
}

function tenGodSimilarity(target: BaziChart, candidate: BaziChart, pillarCount: number) {
  const targetPillars = target.pillars.slice(0, pillarCount);
  const candidatePillars = candidate.pillars.slice(0, pillarCount);
  let matches = 0;
  let total = 0;
  targetPillars.forEach((pillar, index) => {
    const other = candidatePillars[index];
    if (!other) return;
    // 日干的十神恒为“日主”，不应作为所有命盘都能得到的虚假相似项。
    if (pillar.key !== 'day') {
      total += 1;
      if (pillar.tenGodStem === other.tenGodStem) matches += 1;
    }
    // The month branch's main ten-god already has its own eight points.
    if (pillar.key !== 'month') {
      total += 1;
      if (pillar.tenGodBranch === other.tenGodBranch) matches += 1;
    }
  });
  return total ? matches / total : 0;
}

function buildDifferences(
  target: BaziChart,
  candidate: BaziChart,
  pillarCount: number,
  elementFit: number,
) {
  const differences = [2, 1, 0, 3]
    .slice(0, pillarCount)
    .map(index => {
      const other = candidate.pillars[index];
      const current = target.pillars[index];
      return other && current.ganZhi !== other.ganZhi
        ? `${current.label}：${current.ganZhi} / ${other.ganZhi}`
        : null;
    })
    .filter((item): item is string => Boolean(item));
  if (target.structureEvidence.monthCommand.mainTenGod !== candidate.structureEvidence.monthCommand.mainTenGod) {
    differences.push(
      `月令本气十神：${target.structureEvidence.monthCommand.mainTenGod} / ${candidate.structureEvidence.monthCommand.mainTenGod}`,
    );
  }
  if (elementFit < 0.5) differences.push('五行分布差异较明显');
  return differences.length ? differences.slice(0, 3) : [`本次可比的${pillarCount === 4 ? '四' : '三'}柱干支相同`];
}

function buildReasons(
  target: BaziChart,
  candidate: BaziChart,
  pillarCount: number,
  elementFit: number,
  tenGodFit: number,
) {
  const reasons: string[] = [];
  const targetMonth = target.pillars[1];
  const candidateMonth = candidate.pillars[1];
  const targetDay = target.pillars[2];
  const candidateDay = candidate.pillars[2];
  const tentative = targetDay.isApproximate || candidateDay.isApproximate
    || target.birthInfo.unknownTime || candidate.birthInfo.unknownTime ? '暂排' : '';
  if (targetDay.ganZhi === candidateDay.ganZhi) reasons.push(`${tentative}日柱同为${targetDay.ganZhi}`);
  else if (targetDay.stem === candidateDay.stem) reasons.push(`${tentative}日主同为${targetDay.stem}`);
  else if (targetDay.stemElement === candidateDay.stemElement) reasons.push(`${tentative}日主同属${targetDay.stemElement}`);
  if (targetMonth.ganZhi === candidateMonth.ganZhi) reasons.push(`月柱同为${targetMonth.ganZhi}`);
  else if (targetMonth.branch === candidateMonth.branch) reasons.push(`月令同为${targetMonth.branch}月`);
  if (target.pillars[0].ganZhi === candidate.pillars[0].ganZhi) reasons.push(`年柱同为${target.pillars[0].ganZhi}`);
  if (pillarCount === 4 && target.pillars[3].ganZhi === candidate.pillars[3].ganZhi) {
    reasons.push(`同为${target.pillars[3].ganZhi}时柱`);
  }
  if (target.structureEvidence.monthCommand.mainTenGod === candidate.structureEvidence.monthCommand.mainTenGod) {
    reasons.push(`${tentative}月令本气十神同为${target.structureEvidence.monthCommand.mainTenGod}`);
  }
  if (elementFit >= 0.65) reasons.push(`${pillarCount === 4 ? '四柱' : '三柱'}五行分布接近`);
  if (tenGodFit >= 0.5) {
    const positions = pillarCount === 4 ? 6 : 4;
    reasons.push(`${tentative}十神落位有${Math.round(tenGodFit * positions)}/${positions}处相同（另计月令）`);
  }
  if (!reasons.length) {
    for (const [index, pillar] of target.pillars.slice(0, pillarCount).entries()) {
      const other = candidate.pillars[index];
      if (pillar.stem === other.stem) reasons.push(`${pillar.label}天干同为${pillar.stem}`);
      if (pillar.branch === other.branch) reasons.push(`${tentative}${pillar.label}地支同为${pillar.branch}`);
    }
  }
  if (!reasons.length) reasons.push('未见明显共同结构，仅供核对差异');
  return reasons.slice(0, 3);
}

function timeCaution(chart: BaziChart, subject: string) {
  if (comparableTime(chart)) return '';
  if (chart.birthInfo.unknownTime || chart.birthInfo.sourceTimePrecision === 'unknown') {
    return `${subject}时辰未知，日界可能改变日柱和十神`;
  }
  if (chart.pillars[2].isApproximate) return `${subject}时段跨日界，日柱与十神待核`;
  const hour = chart.birthInfo.localMeanSolarHour ?? chart.birthInfo.clockHour;
  if (boundarySensitiveTime(chart) && (hour === 22 || hour === 23)) {
    return `${subject}接近晚子时换日，日柱与十神待核`;
  }
  if (chart.birthInfo.sourceTimePrecision === 'rounded') return `${subject}只有约时记录`;
  if (boundarySensitiveTime(chart)) return `${subject}时刻接近时辰交界`;
  return `${subject}时刻精度不足`;
}

function scoreReference(target: BaziChart, reference: FamousReference): BaziSimilarCase {
  const candidate = referenceChart(reference);
  const useTime = comparableTime(target) && comparableTime(candidate);
  const pillarCount = useTime ? 4 : 3;
  const keys: BaziPillar['key'][] = useTime
    ? ['year', 'month', 'day', 'time']
    : ['year', 'month', 'day'];
  const pillarTotal = keys.reduce((sum, key, index) => (
    sum + pillarScore(target.pillars[index], candidate.pillars[index], key)
  ), 0);
  const elementFit = elementSimilarity(target, candidate, pillarCount);
  const tenGodFit = tenGodSimilarity(target, candidate, pillarCount);
  const monthCommandFit = target.structureEvidence.monthCommand.mainTenGod
    === candidate.structureEvidence.monthCommand.mainTenGod ? 8 : 0;
  const raw = pillarTotal + elementFit * 18 + tenGodFit * 10 + monthCommandFit;
  const maximum = useTime ? 100 : 90;
  const score = Math.max(0, Math.min(100, Math.round(raw / maximum * 100)));
  return {
    referenceId: reference.id,
    referenceRevision: reference.revision,
    score,
    level: useTime && score >= 70 ? 'high' : score >= 50 ? 'moderate' : 'limited',
    scope: useTime ? 'four-pillars' : 'three-pillars',
    breakdown: {
      pillarFit: Math.round(pillarTotal / (useTime ? 64 : 54) * 100),
      elementFit: Math.round(elementFit * 100),
      tenGodFit: Math.round(tenGodFit * 100),
      monthCommandMatch: monthCommandFit > 0,
    },
    candidatePillars: candidate.pillars.slice(0, pillarCount).map(pillar => ({
      key: pillar.key,
      label: pillar.label,
      ganZhi: pillar.ganZhi,
      tenGodStem: pillar.tenGodStem,
      tenGodBranch: pillar.tenGodBranch,
    })),
    reasons: buildReasons(target, candidate, pillarCount, elementFit, tenGodFit),
    differences: buildDifferences(target, candidate, pillarCount, elementFit),
    warning: useTime ? undefined
      : `${[timeCaution(target, '当前命例'), timeCaution(candidate, '名人')].filter(Boolean).join('；')}。仅作三柱暂比，不计时柱。`,
  };
}

function matchesMode(target: BaziChart, reference: FamousReference, mode: BaziSimilarityMode) {
  if (mode === 'overall') return true;
  const candidate = referenceChart(reference);
  if (mode === 'day-master') return target.pillars[2].stem === candidate.pillars[2].stem;
  if (mode === 'day-pillar') return target.pillars[2].ganZhi === candidate.pillars[2].ganZhi;
  return target.pillars[1].branch === candidate.pillars[1].branch;
}

function selectCandidates(target: BaziChart, options: SimilarityOptions) {
  const pool = (options.references ? options.references.filter(isPublishableReference) : PUBLISHED_REFERENCES)
    .filter(reference => reference.id !== target.birthInfo.referenceId);
  const unstable = crossesTerm(target);
  const candidates = unstable ? [] : pool.filter(reference => !crossesTerm(referenceChart(reference)));
  const selected = candidates.filter(reference => matchesMode(target, reference, options.mode ?? 'overall'));
  const fourPillars = comparableTime(target)
    ? selected.filter(reference => comparableTime(referenceChart(reference))).length : 0;
  const coverage: BaziSimilarityCoverage = {
    total: pool.length,
    deferred: pool.length - candidates.length,
    matching: selected.length,
    fourPillars,
    threePillars: selected.length - fourPillars,
    targetWarning: unstable
      ? '当前生辰的年柱或月柱可能跨节气，暂不排序。请先核对出生时刻。'
      : timeCaution(target, '当前命例') || undefined,
  };
  return { selected, coverage };
}

export function getBaziSimilarityCoverage(target: BaziChart, references?: FamousReference[]) {
  return selectCandidates(target, { references }).coverage;
}

export function searchBaziReferences(target: BaziChart, options: SimilarityOptions = {}) {
  const { selected, coverage } = selectCandidates(target, options);
  const matches = selected
    .map(reference => scoreReference(target, reference))
    // Scores are normalized within each scope. A provisional 100 is not a stronger four-pillar match.
    .sort((a, b) => Number(b.level === 'high') - Number(a.level === 'high')
      || b.score - a.score
      || b.candidatePillars.length - a.candidatePillars.length
      || a.referenceId.localeCompare(b.referenceId))
    .slice(0, Math.max(0, options.limit ?? 3));
  return { coverage, matches };
}

export function findSimilarBaziReferences(target: BaziChart, options: SimilarityOptions = {}): BaziSimilarCase[] {
  return searchBaziReferences(target, options).matches;
}
