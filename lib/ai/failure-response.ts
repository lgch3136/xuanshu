import { AiModelSelectionError } from './codex-models';
import { isAiProviderTimeoutError } from './openai-compatible';

export function aiFailureResponse(error?: unknown) {
  const timedOut = (error !== undefined && isAiProviderTimeoutError(error))
    || (error instanceof Error && error.name === 'CodexCliError' && /timed out/.test(error.message));
  const code = error instanceof AiModelSelectionError ? error.code
    : timedOut ? 'provider-timeout'
    : error ? 'provider-error' : 'provider-not-configured';
  const status = error instanceof AiModelSelectionError ? error.status : timedOut ? 504 : 503;
  return new Response('本次模型解读未完成，请重试或选择其他模型。', {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-AI-Error': code, 'Cache-Control': 'no-store' },
  });
}

export function canUseLocalFallback(error?: unknown) {
  return process.env.AI_ALLOW_LOCAL_FALLBACK === '1' && !(error instanceof AiModelSelectionError);
}
