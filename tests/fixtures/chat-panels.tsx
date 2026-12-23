import InsightPanel from '@/components/InsightPanel';
import BaziChatPanel from '@/components/BaziChatPanel';
import { generateChart } from '@/lib/ziwei/algorithm';
import { generateBaziChart } from '@/lib/bazi/algorithm';

interface PendingRequest {
  body: { messages: { content: string }[]; model?: string; provider: string; reasoningEffort?: string; targetDay?: number; readingContext?: { targetDay: number }; birthInfo?: object };
  signal?: AbortSignal | null;
  source?: ReadableStreamDefaultController<Uint8Array>;
  respond: (response: Response) => void;
  cancelled: boolean;
}


export function mockTransport() {
  const requests: PendingRequest[] = [];
  const encoder = new TextEncoder();
  // Ignore abort before headers so tests can deliver late replies in any order.
  const fetch = async (url: RequestInfo | URL, options?: RequestInit) => {
    if (String(url).startsWith('/api/ai/models')) return Response.json({
      defaultProvider: 'deepseek', codexEnabled: true, defaultModel: 'gpt-6-astra', defaultReasoningEffort: 'high',
      localFallback: true,
      deepseekModels: [{ id: 'deepseek-flash', label: 'DeepSeek V4.1 Flash 1214', efforts: ['low', 'high', 'max'], defaultEffort: 'max', isDefault: true }],
      models: [
        { id: 'gpt-6-astra', label: 'GPT-6 Astra', efforts: ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'], defaultEffort: 'medium', isDefault: true },
        { id: 'gpt-5.5', label: 'GPT-5.5', efforts: ['low', 'medium', 'high', 'xhigh'], defaultEffort: 'medium', isDefault: false },
      ],
    });
    if (!['/api/interpret', '/api/bazi/interpret', '/api/heming'].includes(String(url))) throw Error('Unexpected network request');
    return new Promise<Response>(respond => {
      requests.push({ body: JSON.parse(String(options?.body)), signal: options?.signal, respond, cancelled: false });
    });
  };
  return {
    fetch,
    requests,
    respond(index: number, status = 200) {
      const request = requests[index];
      const body = new ReadableStream<Uint8Array>({
        start(source) { request.source = source; },
        cancel() { request.cancelled = true; },
      });
      request.respond(new Response(body, {
        status,
        headers: status === 200
          ? { 'X-AI-Provider': request.body.provider, 'X-AI-Model': request.body.model ?? 'local-reading',
            ...(request.body.model === 'deepseek-flash' ? { 'X-AI-Model-Label': 'DeepSeek V4.1 Flash 1214' } : {}) }
          : { 'X-AI-Error': 'provider-busy' },
      }));
    },
    text(index: number, text: string) {
      requests[index].source!.enqueue(encoder.encode(`data: ${JSON.stringify({ delta: { text } })}\n\n`));
    },
    finish(index: number) {
      requests[index].source!.enqueue(encoder.encode('data: [DONE]\n\n'));
      requests[index].source!.close();
    },
    fail(index: number) { requests[index].source!.error(new Error('offline')); },
  };
}

export function Fixture({ name, day = 13, year = 1992 }: { name: '紫微' | '八字'; day?: number; year?: number }) {
  const birth = { year, month: 5, day: 8, hour: 5, gender: 'male' as const };
  const time = { targetMonth: 8, targetDay: day, targetHour: 9, targetMinute: 30 };
  return name === '八字'
    ? <BaziChatPanel chart={generateBaziChart({ ...birth, ...time, targetYear: 2026 })} />
    : <InsightPanel chart={generateChart(birth)} readingContext={{
        view: 'liuri', activeScope: 'liuri', liunianYear: 2026, ...time, selectedDaXianIndex: 3, label: `2026年8月${day}日`,
      }} />;
}
