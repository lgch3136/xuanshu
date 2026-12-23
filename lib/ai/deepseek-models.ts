import { AiModelSelectionError } from './codex-models';
import type { CodexModelOption } from './model-options';
import { getAiProviderLabel } from './provider-options';

export const DEEPSEEK_FLASH_MODEL = 'deepseek-flash';
export const DEEPSEEK_API_BASE = 'https://api.deepseek.com/v1';
const PRO = 'deepseek-v4-pro';

// The official API uses rolling IDs, not dated IDs. See https://api-docs.deepseek.com/zh-cn/news/news261214/
export function officialFlashLabel(model: string) {
  const endpoint = process.env.DEEPSEEK_BASE_URL?.trim().replace(/\/$/, '');
  if (endpoint && endpoint !== DEEPSEEK_API_BASE && endpoint !== 'https://api.deepseek.com') return;
  if (model === DEEPSEEK_FLASH_MODEL || model === 'deepseek-v4-flash') return 'DeepSeek V4.1 Flash 1214';
}

export function configuredDeepSeekModel() {
  return process.env.DEEPSEEK_MODEL?.trim() || DEEPSEEK_FLASH_MODEL;
}

export function deepSeekModels(allowAlternates = false): CodexModelOption[] {
  if (!process.env.DEEPSEEK_API_KEY?.trim()) return [];
  const configured = configuredDeepSeekModel();
  const standard = [DEEPSEEK_FLASH_MODEL, PRO, 'deepseek-v4-flash'].includes(configured);
  const effort = process.env.DEEPSEEK_REASONING_EFFORT?.trim().toLowerCase();
  const defaultEffort = effort === 'low' ? 'low' : effort === 'high' || effort === 'xhigh' ? 'high' : 'max';
  // Public deployments and custom gateways are pinned to the operator's model.
  const alternate = configured === PRO ? DEEPSEEK_FLASH_MODEL : PRO;
  const ids = allowAlternates && standard && !process.env.DEEPSEEK_BASE_URL?.trim()
    ? [configured, alternate] : [configured];
  return ids.map(id => ({
    id, label: officialFlashLabel(id) ?? getAiProviderLabel(id), isDefault: id === configured,
    efforts: standard ? ['low', 'high', 'max'] : [],
    defaultEffort,
  }));
}

export function validateDeepSeekSelection(allowAlternates: boolean, model?: unknown, effort?: unknown) {
  const options = deepSeekModels(allowAlternates);
  const selected = options.find(item => model === undefined ? item.isDefault : item.id === model);
  if (!selected) throw new AiModelSelectionError('model-unavailable');
  if (effort !== undefined && !selected.efforts.some(value => value === effort)) {
    throw new AiModelSelectionError('reasoning-unavailable');
  }
  return {
    model: selected.id,
    reasoningEffort: selected.efforts.length
      ? selected.efforts.find(value => value === effort) ?? selected.defaultEffort
      : undefined,
  };
}
