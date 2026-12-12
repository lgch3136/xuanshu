'use client';

import { getBaziNatalChatKey, getBaziTimingChatKey } from '@/lib/bazi/chat-context';
import { baziCertainty } from '@/lib/bazi/certainty';
import type { BaziChart } from '@/lib/bazi/types';
import ReadingPanel, { type ReadingTopic } from './ReadingPanel';

interface BaziChatPanelProps {
  chart: BaziChart;
  blocked?: string;
  draftPrompt?: string;
  draftPromptId?: number;
  draftAutoSend?: boolean;
}

const TOPICS: ReadingTopic[] = [
  { label: '总览', prompt: '从日主和月令看，我最值得先理解的特点是什么？请给一个日常例子。' },
  { label: '事业', prompt: '从十神和月令来看，我在怎样的工作分工里容易发挥长处？' },
  { label: '感情', prompt: '相处时，我可能忽略哪些沟通细节？能举个具体的例子吗？' },
  { label: '财运', prompt: '我的收入和开支习惯中，哪一点最值得对照现实核实？请说明财星的依据与局限。' },
  { label: '岁运', prompt: '对照现在选中的大运和流年，流月带来了哪些值得注意的变化？' },
  { label: '喜忌', prompt: '请结合月令、通根、透干解释日主旺衰，以及喜忌判断里还有哪些不确定的地方。' },
];

const pad = (value: number) => String(value).padStart(2, '0');

export default function BaziChatPanel({ chart, blocked, draftPrompt = '', draftPromptId = 0, draftAutoSend = false }: BaziChatPanelProps) {
  const { luck, dayMaster, structureEvidence: { monthCommand } } = chart;
  const { dayPending, monthPending, unknownTime } = baziCertainty(chart);
  const warning = [
    unknownTime && '时辰不详，时柱不作定论。',
    luck.direction === '待确认' && '出生时段跨立春，大运顺逆待确认。',
  ].filter(Boolean).join('');
  const scope = luck.currentYear + '年' + luck.currentMonth + '月' + luck.currentDay + '日 '
    + pad(luck.currentHour) + ':' + pad(luck.currentMinute);
  return <ReadingPanel sessionKey={getBaziNatalChatKey(chart)} blocked={blocked} name="八字" endpoint="/api/bazi/interpret"
    scope={scope} scopeKey={getBaziTimingChatKey(chart)}
    payload={{
      birthInfo: chart.birthInfo, targetYear: luck.currentYear, targetMonth: luck.currentMonth,
      targetDay: luck.currentDay, targetHour: luck.currentHour, targetMinute: luck.currentMinute,
    }}
    topics={TOPICS} draft={{ id: draftPromptId, text: draftPrompt, autoSend: draftAutoSend }}
    warning={warning}
    facts={<div className="reading-facts">
      <strong>{dayPending ? '日主待确认' : dayMaster.stem + dayMaster.element + '日主'} · {monthPending ? '月令待确认' : monthCommand.branch + '月'}</strong>
      {dayPending || monthPending
        ? <p>{dayPending && '出生时段可能跨过换日点，十神暂不确定。'}{monthPending && '请核对出生在交节前还是交节后。'}</p>
        : <p>月支本气为{monthCommand.mainStem}，对日主而言是{monthCommand.mainTenGod}。</p>}
    </div>} />;
}
