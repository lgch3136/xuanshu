import type { AiMessage } from '@/lib/ai/openai-compatible';
import { ALL_BOOKS, getBookBySlug, searchClassics, TOTAL_PARAGRAPHS } from '@/lib/classics';
import {
  buildConversationContext,
  INTERPRETATION_RULES,
  matchesClassicTitle,
  readingMethodology,
  requestedClassicTitles,
  type ReadingMessage,
} from '@/lib/shared/interpretation-context';
import { detectPatterns } from './patterns';
import type { ZiweiChart, ZiweiTransitLayer, ZiweiTransitScope } from './types';

export type ReadingView = 'mingpan' | ZiweiTransitScope | 'hecan';

export interface ReadingContextDigest {
  view: ReadingView;
  activeScope?: ZiweiTransitScope;
  label: string;
  focusBranch?: number;
  alignmentNote?: string;
  selectedDaXianIndex?: number;
  liunianYear?: number;
  targetMonth?: number;
  targetDay?: number;
  targetHour?: number;
  targetMinute?: number;
  daxian?: ReturnType<typeof transitDigest>;
  liunian?: ReturnType<typeof transitDigest>;
  liuyue?: ReturnType<typeof transitDigest>;
  liuri?: ReturnType<typeof transitDigest>;
  liushi?: ReturnType<typeof transitDigest>;
}

export function chartDigest(chart: ZiweiChart) {
  return {
    birthInfo: {
      gender: chart.birthInfo.gender,
      unknownTime: Boolean(chart.birthInfo.unknownTime),
    },
    currentAge: chart.currentAge,
    mingGongBranch: chart.mingGongBranch,
    shenGongBranch: chart.shenGongBranch,
    wuxingJuName: chart.wuxingJuName,
    currentDaXian: chart.daXians[chart.currentDaXianIndex] ?? null,
    palaces: chart.palaces.map(p => ({
      name: p.name,
      branch: p.branch,
      stem: p.stem,
      daXianAge: p.daXianAge,
      isMingGong: p.isMingGong,
      isShenGong: p.isShenGong,
      stars: p.stars.map(s => ({
        name: s.name,
        type: s.type,
        brightness: s.brightness,
        brightnessLabel: s.brightnessLabel,
        siHua: s.siHua,
      })),
      borrowedStars: p.borrowedStars,
      borrowedFromName: p.borrowedFromName,
      changsheng12: p.changsheng12,
      boshi12: p.boshi12,
      jiangqian12: p.jiangqian12,
      suiqian12: p.suiqian12,
    })),
    methodology: readingMethodology(chart.methodology, chart.birthInfo),
  };
}

export function transitDigest(layer: ZiweiTransitLayer) {
  return {
    scope: layer.scope,
    label: layer.label,
    targetYear: layer.targetYear,
    targetMonth: layer.targetMonth,
    targetDay: layer.targetDay,
    targetHour: layer.targetHour,
    targetMinute: layer.targetMinute,
    solarDate: layer.solarDate,
    lunarDate: layer.lunarDate,
    timeLabel: layer.timeLabel,
    startAge: layer.startAge,
    endAge: layer.endAge,
    nominalAge: layer.nominalAge,
    heavenlyStem: layer.heavenlyStem,
    earthlyBranch: layer.earthlyBranch,
    palaceBranch: layer.palaceBranch,
    siHua: layer.siHua,
    palaces: layer.palaces.map(palace => ({
      branch: palace.branch,
      name: palace.name,
      stars: palace.stars.map(star => ({
        name: star.name,
        type: star.type,
        scope: star.scope,
      })),
      jiangqian12: palace.jiangqian12,
      suiqian12: palace.suiqian12,
    })),
  };
}

function classicContext(chart: ZiweiChart, question: string) {
  const requestedTitles = requestedClassicTitles(question, ALL_BOOKS.map(book => book.title));
  const allowedBooks = ALL_BOOKS.filter(book => !requestedTitles.length
    || requestedTitles.some(title => matchesClassicTitle(title, book.title)));
  const topicPalaces = [
    { pattern: /事业|工作|职业|创业|升职/, name: '官禄' },
    { pattern: /财|收入|钱|投资/, name: '财帛' },
    { pattern: /夫妻|感情|婚|恋|伴侣/, name: '夫妻' },
    { pattern: /健康|疾厄|病/, name: '疾厄' },
  ].filter(topic => topic.pattern.test(question)).map(topic => topic.name);
  const focusPalaces = chart.palaces.filter(palace => {
    const name = palace.name.replace(/宫$/, '');
    return question.includes(palace.name) || (name.length > 1 && question.includes(name)) || topicPalaces.includes(name);
  });
  const starNames = Array.from(new Set(chart.palaces.flatMap(palace => palace.stars.map(star => star.name))));
  const explicitTerms = [
    ...starNames.filter(star => question.includes(star)),
    ...focusPalaces.map(palace => palace.name.replace(/宫$/, '')),
    ...['四化', '三方四正', '空宫', '大限', '流年'].filter(term => question.includes(term)),
  ];
  const terms = explicitTerms.length ? explicitTerms : ['三方四正'];
  const hits = Array.from(new Map(terms.flatMap(term => searchClassics(term, TOTAL_PARAGRAPHS))
    .filter(hit => allowedBooks.some(book => book.slug === hit.bookSlug))
    .map(hit => [hit.paragraphId, hit])).values()).slice(0, 6);
  const passages = hits.map(hit => {
    const book = getBookBySlug(hit.bookSlug)!;
    return {
      bookTitle: hit.bookTitle,
      chapterTitle: hit.chapterTitle,
      paragraphId: hit.paragraphId,
      text: hit.text,
      textType: hit.textType,
      sourceUrl: hit.sourceUrl,
      boundary: hit.boundary,
      edition: book.edition,
      reliability: book.reliability,
    };
  });
  return {
    requestedTitles,
    unavailableTitles: requestedTitles.filter(title => !ALL_BOOKS.some(book => matchesClassicTitle(title, book.title))),
    selection: explicitTerms.length ? 'question-terms' : 'methodology-background',
    passages,
    sources: allowedBooks.map(({ title, edition, reliability, sourceUrl, contentStatus }) => ({
      title, edition, reliability, sourceUrl, contentStatus,
    })),
    patterns: requestedTitles.length ? [] : detectPatterns(chart).slice(0, 6).map(pattern => ({
      name: pattern.name,
      kind: pattern.kind,
      palaces: pattern.palaces,
      conditions: pattern.conditions,
      source: pattern.source,
      sourceUrl: pattern.sourceUrl,
      sourceStatus: pattern.sourceStatus,
      boundary: pattern.boundary,
    })),
  };
}

export function buildZiweiAiMessages(
  chart: ZiweiChart,
  rawMessages: ReadingMessage[],
  readingContext: ReadingContextDigest,
  now = new Date(),
): AiMessage[] {
  const conversation = buildConversationContext(rawMessages, '命格总览', now, [chart.birthInfo]);
  return [
    {
      role: 'system',
      content: [
        '你是“玄枢紫微”的紫微斗数研读助手。依据服务端命盘 JSON、有限本地资料与用户问题独立推导，不套用本地成稿。',
        ...INTERPRETATION_RULES,
        '指定宫格优先按 readingContext.focusBranch（子为0，顺排至亥为11）或问题中的地支定位。同一地支核对本命与 activeScope 宫名，不能用本命同名宫替代岁运宫。若有 alignmentNote，先说明校正或缺层；未提供具体日期的年度盘不能推断某一天。',
        '按问题选择相关宫位，联系同宫星曜、三方四正、庙旺与四化给出盘面推导；仅在问题涉及岁运且该层已计算时讨论对应触发线索，不强制罗列全部层级。',
        '命盘 methodology 是本次排盘的唯一口径；不得混入未计算的宫干自化、来因宫、小限或其他流派规则。',
        '组合与格局只是本命结构检索索引，不是富贵贫贱、吉凶或事件证明。使用时保留 conditions 的成立、增强与减力条件及 boundary；sourceStatus 为传统规则索引时不得升级成已校勘原文，也不能把组合 source 的说明当作可任意扩写的引文。',
        '本命星曜的 siHua 是生年四化，readingContext 各层四化须注明大限、流年、流月、流日或流时来源，不混写成本命定论。currentAge/currentDaXian 是排盘时的年龄与大限，不替代所选大限；合参层级若时间不对应，先指出差异，不拼成同一时期。',
        'birthInfo.unknownTime 为 true 时，整盘按暂排时辰生成；命宫、身宫、依时辰安置的星曜及由此生成的三方四正、格局、限运落宫均不确定，不能只给本命加免责声明后确定地解释流年事件。确认时辰后须重排，当前仅能作条件性研读。',
      ].join('\n'),
    },
    {
      role: 'user',
      content: JSON.stringify({
        ...conversation,
        chart: chartDigest(chart),
        readingContext,
        references: classicContext(chart, conversation.question),
      }),
    },
  ];
}
