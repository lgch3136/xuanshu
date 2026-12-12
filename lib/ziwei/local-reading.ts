import { LOCAL_READING_LABEL, localReadingLimit } from '@/lib/shared/interpretation-context';
import type { ReadingContextDigest } from './ai-context';
import { BRANCHES } from '@/lib/ziwei/constants';
import type { Palace, ZiweiChart } from '@/lib/ziwei/types';

const TOPIC_PALACE: Record<string, string> = {
  love: '夫妻宫',
  career: '官禄宫',
  wealth: '财帛宫',
  health: '疾厄宫',
  personality: '命宫',
  overview: '命宫',
};

const SCOPES = { 大限: 'daxian', 流年: 'liunian', 流月: 'liuyue', 流日: 'liuri', 流时: 'liushi' } as const;

const TOPIC_CHECK = {
  love: '宫位不能替你判断对方的心意。可以从一件小事聊起：“我们意见不同时，你更希望我先听完，还是一起想办法？”',
  career: '这格不能决定是否换工作。可以挑最近一次合作，看看让你吃力的是任务本身，还是分工和决定权没有说清。',
  wealth: '这不能用来预测收益。不妨先把固定支出和可调整的预算分开，看看哪一项变化最影响现金流。',
  health: '疾厄宫不能用来判断疾病。如果已有不适，请咨询医生，不要用星曜替代检查。',
  personality: '可以找一次与你平时表现不同的经历，想想当时的环境有什么不同，不必用一颗星给自己定性。',
  overview: '这些是盘面位置，不代表一定会发生什么。要看得更具体，可以选一个关心的宫位再核对。',
};

function majorStars(palace?: Palace) {
  if (!palace) return '未见宫位';
  const names = palace.stars.filter(s => s.type === 'major').map(s => `${s.name}${s.siHua ? `化${s.siHua}` : ''}`);
  if (names.length) return names.join('、');
  if (palace.borrowedStars?.length) return `空宫，借${palace.borrowedFromName ?? '对宫'}${palace.borrowedStars.join('、')}`;
  return '空宫，需借对宫论';
}

function palaceKey(name: string) {
  return name.replace(/宫$/, '').replace('仆役', '交友');
}

function palaceByName(chart: ZiweiChart, name: string) {
  return chart.palaces.find(p => palaceKey(p.name) === palaceKey(name));
}

function detectTopic(prompt: string) {
  if (/夫妻|感情|婚|恋|桃花/.test(prompt)) return 'love';
  if (/官禄|事业|工作|创业|换工作|升职/.test(prompt)) return 'career';
  if (/财|收入|钱|投资|理财/.test(prompt)) return 'wealth';
  if (/疾厄|健康|病|养生/.test(prompt)) return 'health';
  if (/性格|人格|脾气|人际/.test(prompt)) return 'personality';
  return 'overview';
}

const NAMED_PALACE = /(命|兄弟|夫妻|子女|财帛|疾厄|迁移|交友|仆役|官禄|田宅|福德|父母)宫(?!位)/;

// A typed palace name supersedes a previous click. A chart draft carries its own branch.
export function readingFocusBranch(prompt: string, previous?: number) {
  const clicked = prompt.match(/（([子丑寅卯辰巳午未申酉戌亥])位）/)?.[1];
  if (clicked) return BRANCHES.indexOf(clicked);
  return NAMED_PALACE.test(prompt) ? undefined : previous;
}

export function buildLocalReading(
  chart: ZiweiChart, prompt: string, context?: ReadingContextDigest, layerNotes: string[] = [],
) {
  const limit = localReadingLimit(prompt, {
    year: context?.liunianYear, month: context?.targetMonth, day: context?.targetDay,
    hour: context?.targetHour, minute: context?.targetMinute,
  });
  if (limit) return `${LOCAL_READING_LABEL}\n\n${limit}`;
  if (/《|原文|出处/.test(prompt)) {
    return `${LOCAL_READING_LABEL}\n\n本次没有核对指定书目和原文，请在典籍库按篇名查证。盘面推导不能当成引文。`;
  }
  const subject = prompt.split(/[。？\n]/)[0];
  const requested = (Object.keys(SCOPES) as (keyof typeof SCOPES)[]).filter(key => subject.includes(key));
  const missing = requested.find(key => !context?.[SCOPES[key]]);
  if (missing) return `${LOCAL_READING_LABEL}\n\n当前没有${missing}盘，请先切到${missing}再核对，不能用其他层的同名宫代替。`;
  const natalOnly = /本命|原局/.test(subject) && !subject.includes('星曜【') && !requested.length;
  const scope = requested.length === 1 ? SCOPES[requested[0]] : context?.activeScope;
  const layer = !natalOnly && scope ? context?.[scope] : undefined;
  const palaces = layer?.palaces ?? chart.palaces;
  const branch = readingFocusBranch(prompt, context?.focusBranch);
  const named = prompt.match(NAMED_PALACE)?.[0] ?? prompt.match(/【([^】]+)】/)?.[1];
  const topic = detectTopic(prompt.split('\n')[0]);
  const focus = branch !== undefined
    ? palaces.find(p => p.branch === branch)
    : (named && palaces.find(p => palaceKey(p.name) === palaceKey(named)))
      || palaces.find(p => palaceKey(p.name) === palaceKey(TOPIC_PALACE[topic]));
  const natal = chart.palaces.find(p => p.branch === focus?.branch);
  if (!focus || !natal) return `${LOCAL_READING_LABEL}\n\n当前层没有对应的宫位，请重新选择后核对。`;

  const location = `${focus.name}在${BRANCHES[focus.branch]}位`;
  const lead = layer ? `${layer.label}，${location}，对应本命${natal.name}` : `本命${location}`;
  const lines = [
    LOCAL_READING_LABEL,
    layer && context?.alignmentNote,
    chart.birthInfo.unknownTime ? '时辰不详，以下宫位、星曜与限运都依赖暂排时辰，确认时辰后需要重排。' : '',
    `${lead}。这一格的本命主星：${majorStars(natal)}。`,
  ];
  if (layer) {
    const changes = natal.stars.flatMap(star => layer.siHua[star.name] ? [`${star.name}化${layer.siHua[star.name]}`] : []);
    if (changes.length) lines.push(`本层落在这格的四化：${changes.join('、')}，与生年四化分开看。`);
  }
  const related = [6, 4, 8].map(offset => {
    const relatedBranch = (focus.branch + offset) % 12;
    const peer = palaces.find(item => item.branch === relatedBranch);
    const origin = chart.palaces.find(item => item.branch === relatedBranch);
    return `${peer?.name}（${BRANCHES[relatedBranch]}位）：${majorStars(origin)}`;
  });
  lines.push(`同层对宫是${related[0]}。另外两个三合宫是${related.slice(1).join('；')}。`);
  lines.push(TOPIC_CHECK[branch !== undefined ? detectTopic(focus.name) : topic]);
  if (!natalOnly && branch === undefined && !named) lines.push(...layerNotes);
  return lines.filter(Boolean).join('\n\n');
}

export function buildHemingReading(chartA: ZiweiChart, chartB: ZiweiChart, question = '') {
  if (/大限|流年|流月|流日|流时|今年|明年|去年|\d{4}年/.test(question)) {
    return `${LOCAL_READING_LABEL}\n\n合盘只并列两张本命盘，没有计算双方的岁运。要核对某段时间，请分别打开各自的盘并选择同一观察时间。`;
  }
  const limit = localReadingLimit(question);
  if (limit) return `${LOCAL_READING_LABEL}\n\n${limit}`;
  const [focus, suggestion] = /钱|财|预算|支出|收入|资源/.test(question)
    ? ['财帛宫', '钱的分歧可以先谈具体数字：“哪些支出各自决定，超过多少需要一起商量？”']
    : /合伙|合作|协作|分工|工作/.test(question)
    ? ['官禄宫', '先用一件小任务试试分工：“谁负责最后决定，遇到分歧时什么时候再讨论？”']
    : /伴侣|感情|夫妻|婚|恋/.test(question)
    ? ['夫妻宫', '可以各说一件希望对方理解的小事，再问：“你希望我怎么回应？”']
    : ['福德宫', '先从一次真实分歧谈起：“当时你是想先缓一缓，还是希望我当场说清楚？”'];
  const person = (label: string, chart: ZiweiChart) => {
    const note = chart.birthInfo.unknownTime ? '（时辰不详，以下两宫均为暂排）' : '';
    return `**${label}**${note}：命宫见${majorStars(palaceByName(chart, '命宫'))}；${focus}见${majorStars(palaceByName(chart, focus))}。`;
  };
  return [
    LOCAL_READING_LABEL, suggestion, person('甲方', chartA), person('乙方', chartB),
    '这里仅并列两张本命盘的主星，不能据此判断对方的想法，也不能替双方决定关系去留。',
  ].join('\n\n');
}

export function sseText(text: string) {
  const encoder = new TextEncoder();
  const chunks = text.match(/[\s\S]{1,48}/gu) ?? [''];
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ delta: { text: chunk } })}\n\n`));
      }
      controller.enqueue(encoder.encode('data: [DONE]\n\n'));
      controller.close();
    },
  });
}
