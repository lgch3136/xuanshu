import { buildHemingReading } from '@/lib/ziwei/local-reading';
import type { AiMessage } from '@/lib/ai/openai-compatible';
import { readBoundedJson } from '@/lib/ai/request-guard';
import { readingResponse } from '@/lib/ai/reading-response';
import { generateChart } from '@/lib/ziwei/algorithm';
import { parseZiweiBirthInfo } from '@/lib/ziwei/request';
import type { ZiweiChart } from '@/lib/ziwei/types';
import { chartDigest } from '@/lib/ziwei/ai-context';
import { limitReadingText, readChatMessages } from '@/lib/ai/chat-history';
import { buildConversationContext, INTERPRETATION_RULES } from '@/lib/shared/interpretation-context';

function buildHemingAiMessages(
  chartA: ZiweiChart, chartB: ZiweiChart, conversation: ReturnType<typeof buildConversationContext>,
): AiMessage[] {
  return [
    {
      role: 'system',
      content: [
        '你是玄枢的紫微合盘研读助手。chartA 是甲方，chartB 是乙方。只根据本轮两张本命盘，不补写未计算的宫干自化、来因宫、婚期或岁运事件。',
        ...INTERPRETATION_RULES,
        '先弄清问的是合作、家人还是亲密关系，未说明就不假定恋爱关系。围绕所问情境分别指出甲乙双方可核对的宫位和星曜，再比较可能的异同，不给关系打分，不替双方决定合伙或去留。',
        '任一方 birthInfo.unknownTime 为 true 时，明确哪一方是暂排，相关宫位仅作假设。不要替对方揣测动机。能给建议时，给一句双方都能使用的沟通示例。',
      ].join('\n'),
    },
    {
      role: 'user',
      content: JSON.stringify({
        ...conversation,
        readingContext: { view: 'heming', label: '甲乙双方本命盘' },
        chartA: chartDigest(chartA),
        chartB: chartDigest(chartB),
      }),
    },
  ];
}

export async function POST(req: Request): Promise<Response> {
  try {
    const decoded = await readBoundedJson(req, 32_000);
    if (!decoded.ok) return decoded.error;
    if (!decoded.value || typeof decoded.value !== 'object') return new Response('请求内容不完整', { status: 400 });
    const body = decoded.value as Record<string, unknown>;
    const parsedA = parseZiweiBirthInfo(body.birthInfoA);
    const parsedB = parseZiweiBirthInfo(body.birthInfoB);
    if ('error' in parsedA || 'error' in parsedB) return new Response('双方出生信息不完整', { status: 400 });
    const messages = readChatMessages(body.messages);
    const question = typeof body.question === 'string' ? limitReadingText(body.question) : '';
    const last = messages.at(-1);
    if (question && (last?.role !== 'user' || last.content !== question)) {
      messages.push({ role: 'user', content: question });
    }
    const chartA = generateChart(parsedA.birthInfo);
    const chartB = generateChart(parsedB.birthInfo);
    const conversation = buildConversationContext(messages, '两人有哪些异同？相处时可以先谈清什么？',
      new Date(), [chartA.birthInfo, chartB.birthInfo]);
    return await readingResponse(req, body, {
      messages: () => buildHemingAiMessages(chartA, chartB, conversation),
      local: () => buildHemingReading(chartA, chartB, conversation.question),
    });
  } catch {
    return new Response('解读暂时无法完成，请稍后再试。', { status: 500 });
  }
}
