import type { BaziChart } from './types';
import { toAiApiMessages, type ChatHistoryMessage } from '@/lib/ai/chat-history';

export interface BaziChatMessage {
  role: 'user' | 'assistant' | 'context';
  content: string;
  status?: ChatHistoryMessage['status'];
}

export interface BaziApiChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

type BaziTimingLuck = BaziChart['luck'] & Partial<{
  currentDay: number;
  currentHour: number;
  currentMinute: number;
}>;

function keyPart(value: string | number | boolean | null | undefined) {
  return value === undefined || value === null ? '' : String(value);
}

export function getBaziNatalChatKey(chart: BaziChart) {
  const birth = chart.birthInfo;
  return [
    birth.referenceId,
    birth.referenceRevision,
    birth.name,
    birth.year,
    birth.month,
    birth.day,
    birth.hour,
    birth.clockHour,
    birth.clockMinute,
    birth.localMeanSolarYear,
    birth.localMeanSolarMonth,
    birth.localMeanSolarDay,
    birth.localMeanSolarHour,
    birth.localMeanSolarMinute,
    birth.gender,
    birth.unknownTime,
    birth.province,
    birth.city,
    birth.longitude,
    birth.timeZone,
    birth.utcOffsetMinutes,
    birth.solarTermYear,
    birth.solarTermMonth,
    birth.solarTermDay,
    birth.solarTermHour,
    birth.solarTermMinute,
    birth.sourceTimePrecision,
    chart.pillars.map(pillar => `${pillar.key}:${pillar.ganZhi}:${pillar.isApproximate ? 'approx' : 'exact'}`).join('|'),
  ].map(keyPart).join('::');
}

export function getBaziTimingChatKey(chart: BaziChart) {
  const luck = chart.luck as BaziTimingLuck;
  return [
    luck.currentYear,
    luck.currentMonth,
    luck.currentDay,
    luck.currentHour,
    luck.currentMinute,
  ].join('::');
}

export function getBaziTimingContextLabel(chart: BaziChart) {
  const luck = chart.luck as BaziTimingLuck;
  const date = `${luck.currentYear}年${luck.currentMonth}月${luck.currentDay ?? 1}日`;
  const hasClock = Number.isInteger(luck.currentHour) && Number.isInteger(luck.currentMinute);
  if (!hasClock) {
    return `观察日期已更新为 ${date}；后续解读按当前大运、流年与流月重新合参。`;
  }
  const time = `${String(luck.currentHour).padStart(2, '0')}:${String(luck.currentMinute).padStart(2, '0')}`;
  return `观察时刻已更新为 ${date} ${time}；后续解读按当前大运、流年、流月、流日与流时重新合参。`;
}

function withoutTrailingEmptyAssistant(messages: BaziChatMessage[]) {
  const last = messages.at(-1);
  return last?.role === 'assistant' && !last.content.trim() ? messages.slice(0, -1) : messages;
}

export function appendBaziTimingContext(messages: BaziChatMessage[], content: string) {
  const cleaned = withoutTrailingEmptyAssistant(messages);
  const hasConversation = cleaned.some(message => message.role === 'user' || message.role === 'assistant');
  if (!hasConversation) return cleaned;

  const nextContext: BaziChatMessage = { role: 'context', content };
  return cleaned.at(-1)?.role === 'context'
    ? [...cleaned.slice(0, -1), nextContext]
    : [...cleaned, nextContext];
}

export function toBaziApiMessages(messages: BaziChatMessage[]): BaziApiChatMessage[] {
  return toAiApiMessages(messages
    .filter(message => message.content.trim())
    .map(message => message.role === 'context'
      ? { role: 'user', content: `[观察时刻变更] ${message.content}` }
      : { role: message.role, content: message.content, status: message.status }));
}
