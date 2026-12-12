import { defaultCodexSelection, getCodexModelCatalog, AiModelSelectionError } from '@/lib/ai/codex-models';
import { getAiProviderChoice } from '@/lib/ai/provider-options';
import { hasCodexAccess } from '@/lib/ai/request-guard';
import type { AiModelCatalog } from '@/lib/ai/model-options';
import { deepSeekModels } from '@/lib/ai/deepseek-models';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const catalog: AiModelCatalog = {
    defaultProvider: getAiProviderChoice(process.env.AI_PROVIDER),
    codexEnabled: Boolean(process.env.XUANSHU_AI_ACCESS_TOKEN?.trim()),
    models: [],
    deepseekModels: deepSeekModels(hasCodexAccess(request)),
    localFallback: process.env.AI_ALLOW_LOCAL_FALLBACK === '1',
  };
  if (catalog.codexEnabled) {
    if (!hasCodexAccess(request)) catalog.error = 'codex-access-required';
    else {
      try {
        const result = await getCodexModelCatalog(new URL(request.url).searchParams.get('refresh') === '1');
        const defaults = defaultCodexSelection(result.models);
        catalog.models = result.models;
        catalog.defaultModel = defaults.model;
        catalog.defaultReasoningEffort = defaults.reasoningEffort;
      } catch (error) {
        catalog.error = error instanceof AiModelSelectionError ? error.code : 'model-catalog-unavailable';
      }
    }
  } else if (catalog.defaultProvider === 'codex') catalog.defaultProvider = 'deepseek';
  return Response.json(catalog, { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' } });
}
