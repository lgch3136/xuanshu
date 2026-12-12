import { readBoundedJson } from '@/lib/ai/request-guard';
import { readingResponse } from '@/lib/ai/reading-response';
import { generateBaziChart } from '@/lib/bazi/algorithm';
import { buildBaziLocalReading } from '@/lib/bazi/local-reading';
import { buildBaziAiMessages } from '@/lib/bazi/ai-context';
import { parseBaziInterpretRequest } from '@/lib/bazi/request';
import { readChatMessages } from '@/lib/ai/chat-history';
import { readingQuestion } from '@/lib/shared/interpretation-context';

export async function POST(req: Request): Promise<Response> {
  try {
    const decoded = await readBoundedJson(req, 64_000);
    if (!decoded.ok) return decoded.error;
    const body = decoded.value && typeof decoded.value === 'object' ? decoded.value as Record<string, unknown> : {};
    const messages = readChatMessages(body.messages);
    const parsed = parseBaziInterpretRequest({ ...body, messages });
    if ('error' in parsed) return new Response(parsed.error, { status: 400 });

    const chart = generateBaziChart(parsed.birthInfo);
    return await readingResponse(req, body, {
      messages: () => buildBaziAiMessages(chart, messages),
      localModel: 'bazi-local-reading',
      local: () => buildBaziLocalReading(chart, readingQuestion(messages, '请做八字总览', [chart.birthInfo])),
    });
  } catch {
    return new Response('解读暂时无法完成，请稍后再试。', { status: 500 });
  }
}
