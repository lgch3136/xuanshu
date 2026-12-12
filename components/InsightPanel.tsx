'use client';

import { useMemo } from 'react';
import {
  buildPalaceInsightDraft, buildSiHuaInsightDraft, buildStarInsightDraft, ZIWEI_TOPIC_PROMPTS,
  type ZiweiSelectedSiHua, type ZiweiSelectedStar,
} from '@/lib/ziwei/insight-prompts';
import type { ZiweiChart, Palace } from '@/lib/ziwei/types';
import type { ZiweiReadingContext } from './TimeNav';
import ReadingPanel, { type ReadingTopic } from './ReadingPanel';

export type SelectedStarContext = ZiweiSelectedStar;

interface InsightPanelProps {
  chart: ZiweiChart;
  readingState?: 'ready' | 'loading' | 'error';
  readingContext?: ZiweiReadingContext | null;
  selectedPalace?: Palace | null;
  selectedSiHua?: ZiweiSelectedSiHua | null;
  selectedStar?: SelectedStarContext | null;
}

const TOPICS: ReadingTopic[] = [
  { label: '命格', prompt: ZIWEI_TOPIC_PROMPTS.overview, preview: '哪种日常情境最能看出这张盘的特点？' },
  { label: '事业', prompt: ZIWEI_TOPIC_PROMPTS.career, preview: '在团队里，哪种分工更能发挥我的长处？' },
  { label: '感情', prompt: ZIWEI_TOPIC_PROMPTS.love, preview: '亲密关系中，我可以从哪种沟通习惯开始观察？' },
  { label: '财运', prompt: ZIWEI_TOPIC_PROMPTS.wealth, preview: '我的收入与支出习惯里，有哪些地方值得留意？' },
  { label: '性格', prompt: ZIWEI_TOPIC_PROMPTS.personality, preview: '同一个性格特点，为什么有时是长处，有时反而是压力？' },
  { label: '身心', prompt: ZIWEI_TOPIC_PROMPTS.health, preview: '从生活节奏看，什么时候该留些空间给自己？' },
];

function palaceStars(palace?: Palace) {
  if (!palace) return '未确认';
  return palace.stars.filter(star => star.type === 'major').map(star => star.name).join('、')
    || (palace.borrowedStars?.length ? '借看' + palace.borrowedStars.join('、') : '无主星');
}

export default function InsightPanel({ chart, readingState = 'ready', readingContext, selectedPalace, selectedSiHua, selectedStar }: InsightPanelProps) {
  const focus = useMemo(() => {
    if (selectedStar) return buildStarInsightDraft(selectedStar);
    if (selectedSiHua) return buildSiHuaInsightDraft(chart, selectedSiHua);
    if (selectedPalace) return buildPalaceInsightDraft(selectedPalace);
    return null;
  }, [chart, selectedPalace, selectedSiHua, selectedStar]);
  const scope = readingContext?.view === 'mingpan' || !readingContext ? '本命盘' : readingContext.label;
  const main = selectedStar?.palace ?? selectedPalace ?? chart.palaces.find(item =>
    item.branch === (focus?.focusBranch ?? chart.mingGongBranch));
  const opposite = main && chart.palaces.find(item => item.branch === (main.branch + 6) % 12);
  const focusFacts = <div className="reading-facts">
    <strong>{!selectedStar && !selectedPalace && readingContext?.view !== 'mingpan' ? '本命' : ''}{main?.name ?? '命宫'} · {palaceStars(main)}</strong>
    <p>{main?.originName && main.name !== main.originName && '落本命' + main.originName + '，'}
      {opposite && '对宫为本命' + opposite.name + '，' + palaceStars(opposite)}。
    </p>
  </div>;
  return <ReadingPanel blocked={readingState === 'loading' ? '正在核对宫位与四化…' : readingState === 'error' ? '所选盘层还未排好，请回到命盘调整或重试。' : undefined}
    sessionKey={JSON.stringify(chart.birthInfo)} name="紫微" endpoint="/api/interpret"
    scope={scope} scopeKey={!readingContext || readingContext.view === 'mingpan' ? 'mingpan'
      : [readingContext.view, readingContext.activeScope, readingContext.selectedDaXianIndex, readingContext.liunianYear,
        readingContext.targetMonth, readingContext.targetDay, readingContext.targetHour, readingContext.targetMinute].join(':')}
    payload={{ birthInfo: chart.birthInfo, readingContext: readingContext ?? { view: 'mingpan' } }}
    topics={TOPICS} focus={focus ? { ...focus, preview: '选中' + focus.label + '，它与同宫星曜、三方四正有什么联系？' } : null}
    warning={chart.birthInfo.unknownTime ? '时辰不详，命宫与星曜位置仅为暂排。' : undefined}
    focusFacts={focusFacts}
    facts={<div className="reading-facts">
      <strong>命宫 · {palaceStars(chart.palaces.find(item => item.branch === chart.mingGongBranch))}</strong>
      <p>命主 {chart.soulMaster} · 身主 {chart.bodyMaster}</p>
    </div>} />;
}
