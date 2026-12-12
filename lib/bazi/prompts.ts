import type { BaziInsight } from './types';

type InsightPromptTarget = Pick<BaziInsight, 'id' | 'title' | 'summary'>;

const INSIGHT_CLASSIC_QUERY: Record<string, string> = {
  temperament: '性情 日主 五行 气势 调候',
  career: '事业 财官 正财 正官 印 食 大运',
  relationship: '感情 关系 十神 合冲 边界',
  timing: '流年 大运 岁运 调候 触发',
};

export function getBaziInsightClassicQuery(insight?: InsightPromptTarget) {
  if (!insight) return '月令 十神 流年';
  return INSIGHT_CLASSIC_QUERY[insight.id] ?? `${insight.title} 月令 十神`;
}

export function buildBaziInsightAiPrompt(insight: InsightPromptTarget, currentYear?: number) {
  const question = {
    temperament: '哪些习惯可能是我的长处，在哪种情境下又容易给自己添压力？',
    career: '从工作分工和收入方式来看，我可以先拿哪件实际经历做对照？',
    relationship: '相处时哪些沟通习惯值得留意？能举一个双方都好开口的例子吗？',
    timing: '这段时间与平时相比，哪些变化有盘面依据，哪些还看不出来？',
  }[insight.id];
  return [
    `关于${insight.title}，${question}`,
    currentYear ? `请结合选定的 ${currentYear}年大运流年，说说盘面依据。` : '请举一两处盘面依据。',
  ].join('');
}
