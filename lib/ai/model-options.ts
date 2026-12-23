import { getAiProviderLabel, isCodexProvider, type AiProviderChoice } from './provider-options';

export const REASONING_LABELS = {
  none: '关闭', minimal: '极低', low: '低', medium: '中', high: '高',
  xhigh: '超高', max: 'Max', ultra: 'Ultra',
} as const;

export type CodexReasoningEffort = keyof typeof REASONING_LABELS;

export interface CodexModelOption {
  id: string;
  label: string;
  efforts: CodexReasoningEffort[];
  defaultEffort: CodexReasoningEffort;
  isDefault: boolean;
}

export interface AiModelSelection {
  provider: AiProviderChoice | 'local';
  model?: string;
  reasoningEffort?: CodexReasoningEffort;
}

export interface AiModelCatalog {
  defaultProvider: AiProviderChoice;
  codexEnabled: boolean;
  models: CodexModelOption[];
  defaultModel?: string;
  defaultReasoningEffort?: CodexReasoningEffort;
  deepseekModels?: CodexModelOption[];
  localFallback?: boolean;
  error?: string;
}

export function isCodexReasoningEffort(value: unknown): value is CodexReasoningEffort {
  return typeof value === 'string' && Object.hasOwn(REASONING_LABELS, value);
}

export function formatAiSelection(selection: AiModelSelection, label?: string | null) {
  const model = label || getAiProviderLabel(selection.model || selection.provider);
  return selection.reasoningEffort ? `${model} · ${REASONING_LABELS[selection.reasoningEffort]}` : model;
}

export function formatAiResponseSource(provider: string | null, model: string | null, effort: string | null, label?: string | null) {
  if (provider === 'local') return '本地核对（非 AI）';
  if (provider === 'local-fallback') return '本地基础解读';
  if (isCodexProvider(provider ?? undefined) || provider === 'deepseek') return formatAiSelection({
    provider: provider === 'deepseek' ? 'deepseek' : 'codex', model: model ?? undefined,
    reasoningEffort: isCodexReasoningEffort(effort) ? effort : undefined,
  }, provider === 'deepseek' ? label : undefined);
  return getAiProviderLabel(model ?? provider ?? undefined) || '智能解读';
}

export function reconcileModelSelection(selection: AiModelSelection, catalog: AiModelCatalog): AiModelSelection {
  // Never silently replace an explicit offline choice with a remote provider.
  if (selection.provider === 'local') return { provider: 'local' };
  const isGpt = selection.provider === 'codex';
  const options = isGpt ? catalog.models : catalog.deepseekModels ?? [];
  const model = options.find(item => item.id === selection.model)
    ?? options.find(item => isGpt ? item.id === catalog.defaultModel : item.isDefault)
    ?? options[0];
  if (!model) return catalog.localFallback ? { provider: 'local' } : { provider: selection.provider };
  if (!model.efforts.length) return { provider: selection.provider, model: model.id };
  const preferredEffort = selection.model === model.id ? selection.reasoningEffort
    : isGpt ? catalog.defaultReasoningEffort : model.defaultEffort;
  const reasoningEffort = preferredEffort && model.efforts.includes(preferredEffort)
    ? preferredEffort : model.defaultEffort;
  return { provider: selection.provider, model: model.id, reasoningEffort };
}
