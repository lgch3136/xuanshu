import { sseText } from '@/lib/ziwei/local-reading';
import { aiFailureResponse, canUseLocalFallback } from './failure-response';
import { isAiProviderTimeoutError, streamOpenAICompatibleChat, type AiMessage } from './openai-compatible';
import { getAiProviderChoice, normalizeAiProviderChoice, type AiProviderChoice } from './provider-options';
import { hasCodexAccess, withAiRequestGuard } from './request-guard';
import { officialFlashLabel } from './deepseek-models';

interface ReadingSources {
  messages: () => AiMessage[];
  local: () => string;
  localModel?: string;
}

function connectionTimeout(provider: AiProviderChoice) {
  const configured = Number(process.env.AI_PROVIDER_TIMEOUT_MS);
  if (Number.isFinite(configured) && configured > 0) return Math.min(configured, provider === 'codex' ? 240_000 : 30_000);
  return provider === 'codex' ? undefined : 12_000;
}

const STREAM_HEADERS = {
  'Content-Type': 'text/event-stream; charset=utf-8',
  'Cache-Control': 'no-store, no-transform',
  'X-Accel-Buffering': 'no',
};

export async function readingResponse(request: Request, body: Record<string, unknown>, source: ReadingSources) {
  const provider = body.provider === 'local' ? 'local' : body.provider === undefined
    ? getAiProviderChoice(process.env.AI_PROVIDER) : normalizeAiProviderChoice(body.provider);
  if (!provider) return new Response('不支持所选模型', { status: 400 });
  if (provider === 'local' && !canUseLocalFallback()) {
    return new Response('本地核对未开启', {
      status: 403, headers: { 'X-AI-Error': 'local-not-enabled', 'Cache-Control': 'no-store' },
    });
  }
  const localModel = source.localModel ?? 'local-reading';
  let reason = 'missing-api-config';
  try {
    // Local is an explicit destination. It must never construct or send an external request.
    const guarded = await withAiRequestGuard(request, provider, async () => {
      if (provider === 'local') return { provider, model: localModel, stream: sseText(source.local()), reasoningEffort: undefined };
      return streamOpenAICompatibleChat(source.messages(), {
        provider, allowDeepSeekAlternates: hasCodexAccess(request), model: body.model,
        reasoningEffort: body.reasoningEffort, signal: request.signal, timeoutMs: connectionTimeout(provider),
      });
    });
    if ('error' in guarded) return guarded.error;
    const result = guarded.value;
    const label = result?.provider === 'deepseek' ? officialFlashLabel(result.model) : undefined;
    if (result) return new Response(result.stream, {
      headers: {
        ...STREAM_HEADERS,
        'X-AI-Provider': result.provider, 'X-AI-Model': result.model,
        ...(label ? { 'X-AI-Model-Label': label } : {}),
        ...(result.reasoningEffort ? { 'X-AI-Reasoning-Effort': result.reasoningEffort } : {}),
      },
    });
  } catch (error) {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    if (provider === 'local' || body.model !== undefined || !canUseLocalFallback(error)) return aiFailureResponse(error);
    reason = isAiProviderTimeoutError(error) ? 'provider-timeout' : 'provider-error';
  }

  // Only legacy requests without an explicit model may opt into labelled degradation.
  if (body.model !== undefined || !canUseLocalFallback()) return aiFailureResponse();
  return new Response(sseText(source.local()), {
    headers: {
      ...STREAM_HEADERS, 'X-AI-Provider': 'local-fallback',
      'X-AI-Model': localModel, 'X-AI-Degraded-Reason': reason,
    },
  });
}
