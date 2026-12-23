'use client';

import { useEffect, useState } from 'react';
import { DEFAULT_AI_PROVIDER_CHOICE, normalizeAiProviderChoice } from './provider-options';
import { formatAiSelection, isCodexReasoningEffort, reconcileModelSelection, type AiModelCatalog, type AiModelSelection } from './model-options';

export const AI_SELECTION_STORAGE_KEY = 'xuanshu-ai-selection-v1';
const SELECTION_EVENT = 'xuanshu-ai-selection-changed';

export function parseStoredModelSelection(raw: string | null): AiModelSelection | undefined {
  try {
    const value = JSON.parse(raw ?? 'null');
    if (value?.provider === 'local') return { provider: 'local' };
    const provider = normalizeAiProviderChoice(value?.provider);
    if (!provider) return undefined;
    return {
      provider,
      model: typeof value.model === 'string' ? value.model.slice(0, 100) : undefined,
      reasoningEffort: isCodexReasoningEffort(value.reasoningEffort) ? value.reasoningEffort : undefined,
    };
  } catch { return undefined; }
}

function readSelection() {
  try { return parseStoredModelSelection(window.localStorage.getItem(AI_SELECTION_STORAGE_KEY)); }
  catch { return undefined; }
}

function storeSelection(selection: AiModelSelection) {
  try { window.localStorage.setItem(AI_SELECTION_STORAGE_KEY, JSON.stringify(selection)); }
  catch { /* The current page still retains the selection when storage is unavailable. */ }
}

export function useAiModelSelection() {
  const [selection, setSelection] = useState<AiModelSelection>({ provider: DEFAULT_AI_PROVIDER_CHOICE });
  const [catalog, setCatalog] = useState<AiModelCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort('timeout'), 20_000);
    setLoading(true);
    setCatalog(null);
    setError('');
    const saved = readSelection();
    if (saved) setSelection(saved);
    fetch(`/api/ai/models${revision ? '?refresh=1' : ''}`, { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw new Error('model-catalog-unavailable');
        const next: AiModelCatalog = await response.json();
        if (!Array.isArray(next.models) || !normalizeAiProviderChoice(next.defaultProvider)) throw new Error('model-catalog-unavailable');
        if (controller.signal.aborted) return;
        setCatalog(next);
        setError(next.error ?? '');
        // A fresh settings version adopts this deployment's default; later choices persist.
        const remembered = readSelection() ?? { provider: next.defaultProvider };
        setSelection(reconcileModelSelection(remembered, next));
      })
      .catch(() => {
        if (!controller.signal.aborted || controller.signal.reason === 'timeout') setError('model-catalog-unavailable');
      })
      .finally(() => {
        window.clearTimeout(timer);
        if (!controller.signal.aborted || controller.signal.reason === 'timeout') setLoading(false);
      });
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [revision]);

  useEffect(() => {
    const sync = () => {
      const saved = readSelection();
      if (saved && catalog && (saved.provider !== 'codex' || catalog.codexEnabled)) {
        setSelection(reconcileModelSelection(saved, catalog));
      }
    };
    const syncStorage = (event: StorageEvent) => { if (event.key === AI_SELECTION_STORAGE_KEY) sync(); };
    window.addEventListener(SELECTION_EVENT, sync);
    window.addEventListener('storage', syncStorage);
    return () => {
      window.removeEventListener(SELECTION_EVENT, sync);
      window.removeEventListener('storage', syncStorage);
    };
  }, [catalog]);

  const update = (value: AiModelSelection) => {
    const next = catalog ? reconcileModelSelection(value, catalog) : value;
    setSelection(next);
    storeSelection(next);
    window.dispatchEvent(new Event(SELECTION_EVENT));
  };
  const localOnly = selection.provider === 'local' && catalog?.localFallback === true;
  const canSubmit = !loading && !!catalog && (!!selection.model || localOnly);
  return {
    selection, update, catalog, loading, error, canSubmit, localOnly,
    label: localOnly ? '本地核对（非 AI）' : formatAiSelection(selection,
      selection.provider === 'deepseek' ? catalog?.deepseekModels?.find(item => item.id === selection.model)?.label : undefined),
    refresh: () => setRevision(value => value + 1),
    request: selection,
  };
}

export type AiModelController = ReturnType<typeof useAiModelSelection>;
