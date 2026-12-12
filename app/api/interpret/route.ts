import { buildLocalReading, readingFocusBranch } from '@/lib/ziwei/local-reading';
import { readBoundedJson } from '@/lib/ai/request-guard';
import { readingResponse } from '@/lib/ai/reading-response';
import { generateChart } from '@/lib/ziwei/algorithm';
import { parseZiweiBirthInfo } from '@/lib/ziwei/request';
import {
  generateDaXianTransitLayer,
  generateLiunianTransitLayer,
  generateLiuriTransitLayer,
  generateLiushiTransitLayer,
  generateLiuyueTransitLayer,
} from '@/lib/ziwei/transit';
import type { ZiweiChart, ZiweiTransitScope } from '@/lib/ziwei/types';
import { readChatMessages } from '@/lib/ai/chat-history';
import { readingQuestion } from '@/lib/shared/interpretation-context';
import { BRANCHES } from '@/lib/ziwei/constants';
import { isValidZiweiTargetMoment } from '@/lib/ziwei/time-navigation';
import {
  buildZiweiAiMessages as buildAiMessages,
  transitDigest,
  type ReadingContextDigest,
} from '@/lib/ziwei/ai-context';

const TRANSIT_SCOPES: ZiweiTransitScope[] = ['daxian', 'liunian', 'liuyue', 'liuri', 'liushi'];
const TRANSIT_LABELS: Record<ZiweiTransitScope, string> = {
  daxian: '大限',
  liunian: '流年',
  liuyue: '流月',
  liuri: '流日',
  liushi: '流时',
};

function isTransitScope(value: unknown): value is ZiweiTransitScope {
  return typeof value === 'string' && TRANSIT_SCOPES.includes(value as ZiweiTransitScope);
}

function integerPart(value: unknown) {
  const parsed = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  if (typeof parsed !== 'number' || !Number.isInteger(parsed)) throw new RangeError('观察时间或大限不完整');
  return parsed;
}

function siHuaText(siHua: Record<string, string>) {
  const entries = Object.entries(siHua);
  return entries.length ? entries.map(([star, value]) => `${star}化${value}`).join('、') : '本层未返回四化';
}

function transitLayerText(
  title: string,
  layer: ReturnType<typeof transitDigest>,
  chart: ZiweiChart,
) {
  const origin = chart.palaces.find(palace => palace.branch === layer.palaceBranch);
  const flowStars = layer.palaces
    .filter(palace => palace.stars.length)
    .map(palace => `${palace.name}${BRANCHES[palace.branch]}：${palace.stars.map(star => star.name).join('、')}`)
    .slice(0, 8);
  const auxiliaryStarLabel = layer.scope === 'daxian' ? '大限运曜' : '流年动态曜';
  const auxiliaryText = layer.scope === 'daxian' || layer.scope === 'liunian'
    ? flowStars.length
      ? `${auxiliaryStarLabel}落点：${flowStars.join('；')}。`
      : `本层没有额外${auxiliaryStarLabel}，仍以宫位移动与四化为主要观察线索。`
    : '本层按宫位轮转与四化观察，不额外叠加月、日、时流曜。';
  return `**【${title}】**
${layer.label}，本层命宫在${BRANCHES[layer.palaceBranch]}，叠到本命【${origin?.name ?? '对应宫位'}】；层干支为${layer.heavenlyStem}${layer.earthlyBranch}。
四化：${siHuaText(layer.siHua)}。
${auxiliaryText}`;
}

function buildContextualLocalReading(
  chart: ZiweiChart,
  prompt: string,
  readingContext: ReadingContextDigest,
) {
  const sections: string[] = [];
  TRANSIT_SCOPES.forEach(scope => {
    const layer = readingContext[scope];
    if (layer) sections.push(transitLayerText(`${TRANSIT_LABELS[scope]}层`, layer, chart));
  });
  if (readingContext.view === 'hecan') {
    const included = TRANSIT_SCOPES.filter(scope => readingContext[scope]).map(scope => TRANSIT_LABELS[scope]);
    const heading = included.length === 2 && readingContext.activeScope === 'liunian' ? '三盘合参次序' : '多层合参次序';
    sections.push(`**【${heading}】**
先以本命盘定长期结构，再按${included.join('、')}由长至短逐层收窄；上层提供背景，下层只作目标时刻的触发线索，多层同见才提高关注度，任何一层都不等于确定事件。`);
  }
  return buildLocalReading(chart, prompt, readingContext, sections);
}

function buildReadingContextDigest(chart: ZiweiChart, value: unknown): ReadingContextDigest {
  if (value == null) return { view: 'mingpan', label: '本命盘' };
  if (typeof value !== 'object' || Array.isArray(value)) throw new RangeError('解读范围无效');
  const record = value as Record<string, unknown>;
  const { view, focusBranch } = record;
  if (focusBranch !== undefined && !chart.palaces.some(p => p.branch === focusBranch)) {
    throw new RangeError('所选宫位无效');
  }
  const focus = typeof focusBranch === 'number' ? { focusBranch } : {};
  if (view === 'mingpan') return { view, label: '本命盘', ...focus };
  if (!isTransitScope(view) && view !== 'hecan') throw new RangeError('解读层级无效');
  const activeScope = view === 'hecan' ? record.activeScope ?? 'liunian' : view;
  if (!isTransitScope(activeScope)) throw new RangeError('合参层级无效');
  const included = view === 'hecan'
    ? TRANSIT_SCOPES.slice(0, TRANSIT_SCOPES.indexOf(activeScope) + 1)
    : [activeScope];
  const result: ReadingContextDigest = { view, activeScope, label: '', ...focus };
  const requested = record.selectedDaXianIndex === undefined ? undefined : integerPart(record.selectedDaXianIndex);
  let index = requested ?? chart.currentDaXianIndex;
  if (activeScope !== 'daxian') {
    const year = integerPart(record.liunianYear);
    const exact = activeScope !== 'liunian';
    result.liunianYear = year;
    if (exact) {
      const target = {
        year, month: integerPart(record.targetMonth), day: integerPart(record.targetDay),
        hour: integerPart(record.targetHour), minute: integerPart(record.targetMinute),
      };
      if (!isValidZiweiTargetMoment(target)) throw new RangeError('观察时刻无效');
      Object.assign(result, {
        targetMonth: target.month, targetDay: target.day, targetHour: target.hour, targetMinute: target.minute,
      });
      if (included.includes('liunian')) result.liunian = transitDigest(generateLiunianTransitLayer(chart.birthInfo, target));
      if (included.includes('liuyue')) result.liuyue = transitDigest(generateLiuyueTransitLayer(chart.birthInfo, target));
      if (included.includes('liuri')) result.liuri = transitDigest(generateLiuriTransitLayer(chart.birthInfo, target));
      if (included.includes('liushi')) result.liushi = transitDigest(generateLiushiTransitLayer(chart.birthInfo, target));
    } else {
      result.liunian = transitDigest(generateLiunianTransitLayer(chart.birthInfo, year));
    }
    // The calendar year alone can select the next decade before lunar new year.
    if (view === 'hecan') {
      const age = result.liunian?.nominalAge;
      if (age === undefined) throw new RangeError('缺少合参虚岁');
      index = chart.daXians.findIndex(item => item.startAge <= age && age <= item.endAge);
      if (index < 0) {
        result.alignmentNote = `观察时刻虚岁${age}，不在已排大限内，本次不合并大限。`;
      } else if (requested !== undefined && requested !== index) {
        result.alignmentNote = `所选大限与观察时刻不符，已按虚岁${age}对齐。`;
      }
    }
  }
  if (included.includes('daxian') && (activeScope === 'daxian' || index >= 0)) {
    const dx = chart.daXians[index];
    if (!dx) throw new RangeError('所选大限无效');
    result.selectedDaXianIndex = index;
    result.daxian = transitDigest(generateDaXianTransitLayer(chart.birthInfo, dx.startAge, dx.endAge));
  }
  const labels = included.map(scope => result[scope]?.label).filter(Boolean);
  result.label = labels.join(' · ') + (view === 'hecan' ? '合参' : '');
  return result;
}

export async function POST(req: Request): Promise<Response> {
  try {
    const decoded = await readBoundedJson(req, 64_000);
    if (!decoded.ok) return decoded.error;
    if (!decoded.value || typeof decoded.value !== 'object') return new Response('请求内容不完整', { status: 400 });
    const body = decoded.value as Record<string, unknown>;
    const parsedBirth = parseZiweiBirthInfo(body.birthInfo);
    if ('error' in parsedBirth) return new Response(parsedBirth.error, { status: 400 });
    const chart = generateChart(parsedBirth.birthInfo);
    let readingContext: ReadingContextDigest;
    try {
      readingContext = buildReadingContextDigest(chart, body.readingContext);
    } catch (error) {
      if (error instanceof RangeError) return new Response(error.message, { status: 400 });
      throw error;
    }
    const messages = readChatMessages(body.messages);
    const prompt = readingQuestion(messages, '命格总览', [chart.birthInfo]);
    readingContext.focusBranch = readingFocusBranch(prompt, readingContext.focusBranch);
    return await readingResponse(req, body, {
      messages: () => buildAiMessages(chart, messages, readingContext),
      local: () => readingContext.view === 'mingpan'
        ? buildLocalReading(chart, prompt, readingContext)
        : buildContextualLocalReading(chart, prompt, readingContext),
    });
  } catch {
    return new Response('解读暂时无法完成，请稍后再试。', { status: 500 });
  }
}
