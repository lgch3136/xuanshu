import type { AiMessage } from '@/lib/ai/openai-compatible';
import {
  buildConversationContext,
  INTERPRETATION_RULES,
  matchesClassicTitle,
  readingMethodology,
  requestedClassicTitles,
  type ReadingMessage,
} from '@/lib/shared/interpretation-context';
import {
  getAllBaziClassicEntries,
  getAllBaziClassicPassages,
  getAllBaziClassicSources,
  getBaziClassicEntries,
  searchBaziClassicPassages,
} from './classics';
import { compactBaziChart } from './local-reading';
import type { BaziChart } from './types';

function classicContext(chart: BaziChart, question: string) {
  const sources = getAllBaziClassicSources();
  const requestedTitles = requestedClassicTitles(question, sources.flatMap(source => [source.source, source.canonicalTitle]));
  const matchesSource = (requested: string, source: typeof sources[number]) =>
    matchesClassicTitle(requested, source.source) || matchesClassicTitle(requested, source.canonicalTitle);
  const selectedSources = requestedTitles.length
    ? sources.filter(source => requestedTitles.some(title => matchesSource(title, source)))
    : sources;
  const allowed = new Set(selectedSources.map(source => source.source));
  const passages = requestedTitles.length
    ? getAllBaziClassicPassages().filter(passage => allowed.has(passage.source)).slice(0, 6)
    : searchBaziClassicPassages(question, chart, 4);
  const principles = requestedTitles.length
    ? getAllBaziClassicEntries().filter(entry => allowed.has(entry.source))
    : getBaziClassicEntries(question, chart);
  const cited = new Set([...passages, ...principles].map(item => item.source));
  return {
    requestedTitles,
    unavailableTitles: requestedTitles.filter(title => !sources.some(source => matchesSource(title, source))),
    selection: requestedTitles.length ? 'requested-books' : 'topic-and-chart-background',
    principles,
    passages,
    sources: selectedSources.filter(source => cited.has(source.source)),
  };
}

function chartContext(chart: BaziChart) {
  const compact = compactBaziChart(chart);
  const unknownTime = Boolean(chart.birthInfo.unknownTime) || chart.elementBasis === 'three-pillars-estimate';
  const luck = compact.luck;
  return {
    birthInfo: compact.birthInfo,
    dayMaster: { stem: chart.dayMaster.stem, element: chart.dayMaster.element, yinYang: chart.dayMaster.yinYang },
    structureEvidence: compact.structureEvidence,
    methodology: readingMethodology(compact.methodology, chart.birthInfo),
    elementBasis: compact.elementBasis,
    elements: compact.elements,
    usefulElements: compact.usefulElements,
    dominantElement: compact.dominantElement,
    missingElements: compact.missingElements,
    uncertaintyNotes: compact.uncertaintyNotes,
    pillars: compact.pillars.filter((_, index) => !unknownTime || chart.pillars[index].key !== 'time'),
    omittedPillars: unknownTime ? [{ key: 'time', reason: '时辰不详，暂排时柱不作为解读依据' }] : [],
    taiYuan: compact.taiYuan,
    mingGong: unknownTime ? undefined : compact.mingGong,
    shenGong: unknownTime ? undefined : compact.shenGong,
    // Keep computed timing facts; local prose and domain curves are not model conclusions.
    luck: {
      direction: luck.direction,
      startAgeText: luck.startAgeText,
      observationNote: luck.observationNote,
      // The first (pre-luck) interval starts on the actual birth date.
      currentDaYun: luck.currentDaYun?.isBeforeStart
        ? { isBeforeStart: true, ganZhi: '起运前' }
        : unknownTime && luck.currentDaYun
        ? { ganZhi: luck.currentDaYun.ganZhi, isApproximate: true }
        : luck.currentDaYun,
      currentAnnual: luck.currentAnnual,
      currentLiuYue: luck.currentLiuYue,
      currentLiuRi: luck.currentLiuRi,
      currentLiuShi: luck.currentLiuShi,
      annualFortunes: luck.annualFortunes,
      monthlyFortunes: luck.monthlyFortunes,
      auxiliaryPillars: luck.auxiliaryPillars.filter(pillar => !unknownTime || pillar.key !== 'dayun'),
      relations: luck.relations,
    },
  };
}

export function buildBaziAiMessages(
  chart: BaziChart,
  rawMessages: ReadingMessage[],
  now = new Date(),
): AiMessage[] {
  const conversation = buildConversationContext(rawMessages, '请做八字总览', now, [chart.birthInfo]);
  return [
    {
      role: 'system',
      content: [
        '你是“玄枢八字”的子平八字研读助手。依据服务端八字 JSON、有限本地经典资料与用户问题独立推导，不套用本地成稿。',
        ...INTERPRETATION_RULES,
        '涉及旺衰、格局或补偏时先核对 structureEvidence 的月令、同气藏干和透干证据；不要为了复述这些字段打断无关的局部问答。',
        '五行百分比、missingElements 与 usefulElements 只是简化分布和补偏观察，不是得令、通根、身强身弱、格局、调候或喜用神判定；不能仅凭占比或单一十神下结论。methodology.notCalculated 中的项目不得假装已经自动判定。',
        'elementBasis 为 three-pillars-estimate 或 birthInfo.unknownTime 为 true 时须说明是三柱估算，暂排时柱已从解读依据排除。保留各柱 isApproximate 与 uncertaintyNotes：年/月节界及晚子时也可能影响年柱、月令、日主、十神与大运顺逆，不能只给时柱加免责声明后把其他受影响项定论。',
        'luck 中 current 前缀表示 readingContext 所选时刻，不是现实今天；起运时辰不详或 direction 为待确认时，不得断定精确交运日或唯一运限。月度代表日期不能充当节气交接时刻。',
        '岁运结构线内部数值仅用于同一大运内的关联密度展示，不是吉凶、概率、财富、事业、关系或健康分数；合冲刑害等关系是观察线索，不等于具体事件。',
      ].join('\n'),
    },
    {
      role: 'user',
      content: JSON.stringify({
        ...conversation,
        readingContext: {
          label: '八字所选观察时刻',
          timeZone: 'Asia/Shanghai',
          year: chart.luck.currentYear,
          month: chart.luck.currentMonth,
          day: chart.luck.currentDay,
          hour: chart.luck.currentHour,
          minute: chart.luck.currentMinute,
        },
        chart: chartContext(chart),
        references: classicContext(chart, conversation.question),
      }),
    },
  ];
}
