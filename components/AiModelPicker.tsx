'use client';

import { RefreshCw } from 'lucide-react';
import { getAiProviderLabel } from '@/lib/ai/provider-options';
import { REASONING_LABELS, type CodexModelOption } from '@/lib/ai/model-options';
import type { AiModelController } from '@/lib/ai/use-model-selection';

const CATALOG_ERRORS: Record<string, string> = {
  'codex-access-required': 'GPT 需本机授权。用玄枢开关打开网页或复制手机地址。',
  'codex-login-required': '请先在本机 Codex 登录 ChatGPT，再刷新。',
  'model-catalog-unavailable': '暂时无法读取模型，请刷新重试。',
};

function option(model: CodexModelOption, provider: 'codex' | 'deepseek') {
  return <option key={model.id} value={provider + ':' + model.id}>{model.label || getAiProviderLabel(model.id)}</option>;
}

export default function AiModelPicker({ controller, disabled = false }: { controller: AiModelController; disabled?: boolean }) {
  const { selection, catalog, update, loading, error, canSubmit, localOnly } = controller;
  const gpt = catalog?.models ?? [];
  const deepseek = catalog?.deepseekModels ?? [];
  const model = (selection.provider === 'codex' ? gpt : deepseek).find(item => item.id === selection.model);
  const value = model ? selection.provider + ':' + model.id : localOnly ? 'local' : '';
  const notice = !loading && !canSubmit && (
    selection.provider === 'local' && catalog ? '本地核对未开启。'
      : error ? CATALOG_ERRORS[error] ?? CATALOG_ERRORS['model-catalog-unavailable'] : '这里暂未开通智能解读，仍可查看命盘。'
  );
  return (
    <div className="ai-model-picker" aria-busy={loading}>
      <div className="model-line">
        <select aria-label="解读模型" title="选择解读模型" value={value}
          disabled={disabled || loading || (!gpt.length && !deepseek.length && !catalog?.localFallback)}
          onChange={event => {
            const nextValue = event.target.value;
            const provider = nextValue.startsWith('codex:') ? 'codex' : 'deepseek';
            const next = (provider === 'codex' ? gpt : deepseek).find(item => provider + ':' + item.id === nextValue);
            if (nextValue === 'local') update({ provider: 'local' });
            else if (next) {
              const preferred = selection.provider === provider ? selection.reasoningEffort : undefined;
              update({ provider, model: next.id, reasoningEffort: preferred && next.efforts.includes(preferred)
                ? preferred : provider === 'codex' && next.efforts.includes('high') ? 'high' : next.defaultEffort });
            }
          }}>
          {!value && <option value="" disabled>{loading ? '读取模型中' : selection.provider === 'codex' ? 'GPT 暂不可用'
            : gpt.length + deepseek.length ? '请选择解读模型' : '暂无可用模型'}</option>}
          {gpt.length > 0 && <optgroup label="GPT · 本机 Codex">{gpt.map(item => option(item, 'codex'))}</optgroup>}
          {deepseek.length > 0 && <optgroup label="DeepSeek">{deepseek.map(item => option(item, 'deepseek'))}</optgroup>}
          {catalog?.localFallback && <option value="local">本地核对（非 AI）</option>}
        </select>
        {model && model.efforts.length > 0 && (
          <select aria-label="思考强度" title="思考强度" value={selection.reasoningEffort ?? ''}
            disabled={disabled || loading} onChange={event => {
              const effort = model.efforts.find(item => item === event.target.value);
              if (effort) update({ ...selection, reasoningEffort: effort });
            }}>
            {model.efforts.map(effort => <option key={effort} value={effort}>{REASONING_LABELS[effort]}</option>)}
          </select>
        )}
        {(catalog?.codexEnabled || error) && <button className="model-refresh" type="button" title="刷新模型列表"
          aria-label="刷新模型列表" disabled={disabled || loading} onClick={controller.refresh}>
          <RefreshCw size={15} className={loading ? 'animate-spin' : undefined} />
        </button>}
      </div>
      {notice && <p className="model-notice" role="status">{notice}{gpt.length + deepseek.length > 0 ? '也可切换模型。' : ''}</p>}
    </div>
  );
}
