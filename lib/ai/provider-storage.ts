import {
  AI_PROVIDER_STORAGE_KEY,
  DEFAULT_AI_PROVIDER_CHOICE,
  getAiProviderChoice,
  type AiProviderChoice,
} from './provider-options';

export function readStoredAiProviderChoice(
  fallback: AiProviderChoice = DEFAULT_AI_PROVIDER_CHOICE,
): AiProviderChoice {
  if (typeof window === 'undefined') return fallback;
  try {
    return getAiProviderChoice(window.localStorage.getItem(AI_PROVIDER_STORAGE_KEY), fallback);
  } catch {
    return fallback;
  }
}

export function writeStoredAiProviderChoice(provider: AiProviderChoice) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AI_PROVIDER_STORAGE_KEY, provider);
  } catch {
    // Storage can be blocked in restricted browser contexts; model choice remains in state.
  }
}
