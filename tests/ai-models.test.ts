import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as getModels } from '../app/api/ai/models/route';
import { POST as ziwei } from '../app/api/interpret/route';
import { POST as bazi } from '../app/api/bazi/interpret/route';
import { POST as heming } from '../app/api/heming/route';
import { AiModelSelectionError, getCodexModelCatalog, parseCodexModels, validateCodexSelection } from '../lib/ai/codex-models';
import { buildCodexCliArgs, runCodexCliChat } from '../lib/ai/codex-cli';
import { formatAiResponseSource, reconcileModelSelection, type CodexModelOption } from '../lib/ai/model-options';
import { streamOpenAICompatibleChat } from '../lib/ai/openai-compatible';
import { parseStoredModelSelection } from '../lib/ai/use-model-selection';

vi.mock('../lib/ai/codex-models', async importOriginal => ({
  ...await importOriginal<typeof import('../lib/ai/codex-models')>(),
  getCodexModelCatalog: vi.fn(),
}));
vi.mock('../lib/ai/codex-cli', async importOriginal => ({
  ...await importOriginal<typeof import('../lib/ai/codex-cli')>(),
  runCodexCliChat: vi.fn(),
}));

const models: CodexModelOption[] = [
  { id: 'gpt-5.6-sol', label: 'GPT-5.6-Sol', efforts: ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'], defaultEffort: 'low', isDefault: true },
  { id: 'gpt-6-astra', label: 'GPT-6-Astra', efforts: ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'], defaultEffort: 'medium', isDefault: false },
  { id: 'gpt-5.5', label: 'GPT-5.5', efforts: ['low', 'medium', 'high', 'xhigh'], defaultEffort: 'medium', isDefault: false },
];
const birthInfo = { year: 1990, month: 5, day: 12, hour: 5, gender: 'male' };
let requestId = 0;
function request(path: string, extra = {}) {
  return new Request(`http://localhost:3000${path}`, {
    method: 'POST',
    headers: { Origin: 'http://localhost:3000', Cookie: 'xuanshu-ai-access=test-model-token', 'User-Agent': `model-test-${requestId++}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ birthInfo, birthInfoA: birthInfo, birthInfoB: birthInfo, provider: 'codex', model: 'gpt-6-astra', reasoningEffort: 'high', messages: [{ role: 'user', content: '请说明两条盘面依据' }], ...extra }),
  });
}
beforeEach(() => {
  vi.stubEnv('XUANSHU_AI_ACCESS_TOKEN', 'test-model-token');
  vi.stubEnv('AI_PROVIDER', 'codex');
  vi.stubEnv('CODEX_MODEL', 'gpt-5.6-sol');
  vi.stubEnv('CODEX_REASONING_EFFORT', 'high');
  vi.stubEnv('CODEX_CLI_PATH', '/test/desktop/codex');
  vi.stubEnv('AI_ALLOW_LOCAL_FALLBACK', undefined);
  vi.mocked(getCodexModelCatalog).mockResolvedValue({ models, authenticated: true });
  vi.mocked(runCodexCliChat).mockResolvedValue('根据盘面资料，以下是可核对的结构说明。');
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe('DeepSeek rolling model release', () => {
  beforeEach(() => {
    vi.stubEnv('AI_PROVIDER', 'deepseek');
    vi.stubEnv('XUANSHU_AI_ACCESS_TOKEN', undefined);
    vi.stubEnv('DEEPSEEK_API_KEY', 'synthetic-only');
    vi.stubEnv('DEEPSEEK_MODEL', undefined);
    vi.stubEnv('DEEPSEEK_BASE_URL', undefined);
    vi.stubEnv('DEEPSEEK_REASONING_EFFORT', 'max');
  });

  it.each([
    ['紫微', ziwei, '/api/interpret'], ['八字', bazi, '/api/bazi/interpret'], ['合盘', heming, '/api/heming'],
  ] as const)('%s sends the API alias and matches the release in the menu and response', async (_name, post, path) => {
    const catalog = await (await getModels(new Request('https://example.com/api/ai/models'))).json();
    expect(catalog.deepseekModels).toEqual([expect.objectContaining({
      id: 'deepseek-flash', label: 'DeepSeek V4.1 Flash 1214', isDefault: true, defaultEffort: 'max',
    })]);
    const upstream = vi.fn<typeof fetch>().mockResolvedValue(
      new Response('data: {"choices":[{"delta":{"content":"测试"}}]}\n\ndata: [DONE]\n\n'),
    );
    vi.stubGlobal('fetch', upstream);
    const response = await post(request(path, { provider: 'deepseek', model: 'deepseek-flash', reasoningEffort: undefined }));
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('[DONE]');
    const [url, init] = upstream.mock.calls[0];
    expect(url).toBe('https://api.deepseek.com/v1/chat/completions');
    expect(JSON.parse(String(init?.body))).toMatchObject({
      model: 'deepseek-flash', reasoning_effort: 'max', thinking: { type: 'enabled' },
    });
    const header = response.headers;
    expect(header.get('X-AI-Model')).toBe('deepseek-flash');
    expect(header.get('X-AI-Model-Label')).toBe(catalog.deepseekModels[0].label);
    expect(formatAiResponseSource(header.get('X-AI-Provider'), header.get('X-AI-Model'),
      header.get('X-AI-Reasoning-Effort'), header.get('X-AI-Model-Label'))).toBe('DeepSeek V4.1 Flash 1214 · Max');
  });

  it.each([
    ['deepseek-v4-flash', 'https://api.deepseek.com/v1/', 'DeepSeek V4.1 Flash 1214'],
    ['deepseek-v4-pro', undefined, 'DeepSeek V4 Pro'],
    ['deepseek-flash', 'https://example.com/v1', 'DeepSeek Flash'],
  ])('respects the provider and release for %s via %s', async (id, endpoint, label) => {
    vi.stubEnv('DEEPSEEK_MODEL', id);
    vi.stubEnv('DEEPSEEK_BASE_URL', endpoint);
    const catalog = await (await getModels(new Request('https://example.com/api/ai/models'))).json();
    expect(catalog.deepseekModels).toEqual([expect.objectContaining({ id, label })]);
  });
});

describe('actual Codex model selection', () => {
  it('keeps models collected after the first catalog page', () => {
    const entries = Array.from({ length: 101 }, (_, index) => ({
      model: index === 100 ? 'gpt-6-astra' : `gpt-test-${index}`,
      supportedReasoningEfforts: [{ reasoningEffort: 'high' }],
      defaultReasoningEffort: 'high',
    }));
    const parsed = parseCodexModels(entries);
    expect(parsed).toHaveLength(101);
    expect(parsed.at(-1)?.id).toBe('gpt-6-astra');
  });

  it('labels actual response provenance independently of the next model selection', () => {
    expect(formatAiResponseSource('codex-cli', 'gpt-6-astra', 'high')).toBe('GPT-6 Astra · 高');
    expect(formatAiResponseSource('local-fallback', 'local-reading', null)).toBe('本地基础解读');
    expect(formatAiResponseSource('deepseek', 'deepseek-v4-pro', 'low')).toBe('DeepSeek V4 Pro · 低');
    expect(formatAiResponseSource('deepseek', 'deepseek-flash', null)).toBe('DeepSeek Flash');
  });
  it('keeps Astra and the model-specific effort ranges, excludes hidden and malformed entries', () => {
    const entries = models.map(model => ({ model: model.id, displayName: model.label, defaultReasoningEffort: model.defaultEffort, supportedReasoningEfforts: model.efforts.map(reasoningEffort => ({ reasoningEffort })), isDefault: model.isDefault }));
    expect(parseCodexModels([...entries, { ...entries[0], model: 'hidden', hidden: true }, { ...entries[0], model: '--config=evil' }, { ...entries[0], model: 'image-only', inputModalities: ['image'] }, entries[0]])).toEqual(models);
    expect(parseCodexModels(null)).toEqual([]);
  });

  it('validates model and effort together instead of silently changing the requested model', () => {
    expect(validateCodexSelection(models, 'gpt-6-astra', 'ultra')).toEqual({ model: 'gpt-6-astra', reasoningEffort: 'ultra' });
    expect(validateCodexSelection(models)).toEqual({ model: 'gpt-5.6-sol', reasoningEffort: 'high' });
    for (const value of ['unknown', '--help', 'gpt-6-astra; echo bad', null, {}]) expect(() => validateCodexSelection(models, value)).toThrow(AiModelSelectionError);
    for (const value of ['ultra', 'max', null, {}]) expect(() => validateCodexSelection(models, 'gpt-5.5', value)).toThrow(AiModelSelectionError);
  });

  it('stores a versioned choice and resets an incompatible effort on model change', () => {
    expect(parseStoredModelSelection('{broken')).toBeUndefined();
    const offline = parseStoredModelSelection('{"provider":"local","model":"ignored"}')!;
    expect(offline).toEqual({ provider: 'local' });
    expect(reconcileModelSelection(offline, { defaultProvider: 'codex', codexEnabled: true, models }))
      .toEqual({ provider: 'local' });
    expect(reconcileModelSelection({ provider: 'codex' }, {
      defaultProvider: 'codex', codexEnabled: true, models: [], localFallback: true,
    })).toEqual({ provider: 'local' });
    expect(parseStoredModelSelection('{"provider":"unknown"}')).toBeUndefined();
    const saved = parseStoredModelSelection('{"provider":"codex","model":"gpt-6-astra","reasoningEffort":"ultra"}')!;
    expect(saved.reasoningEffort).toBe('ultra');
    expect(reconcileModelSelection({ ...saved, model: 'gpt-5.5' }, { defaultProvider: 'codex', codexEnabled: true, models })).toEqual({ provider: 'codex', model: 'gpt-5.5', reasoningEffort: 'medium' });
  });

  it('sends Astra and Ultra to the same configured runtime used by discovery', async () => {
    const result = await streamOpenAICompatibleChat([{ role: 'user', content: '测试' }], { provider: 'codex', model: 'gpt-6-astra', reasoningEffort: 'ultra' });
    expect(result).toMatchObject({ model: 'gpt-6-astra', reasoningEffort: 'ultra' });
    const [config, , options] = vi.mocked(runCodexCliChat).mock.calls[0];
    expect(config).toMatchObject({ command: '/test/desktop/codex', model: 'gpt-6-astra', reasoningEffort: 'ultra' });
    expect(options?.timeoutMs).toBe(600_000);
    const args = buildCodexCliArgs(config);
    expect(args.slice(-3)).toEqual(['-m', 'gpt-6-astra', '-']);
    expect(args).toContain('model_reasoning_effort="ultra"');
    expect(args).toContain('--ignore-user-config');
    await result?.stream.cancel();
  });

  it('does not list account models to an unauthorised device or on a cloud-only deployment', async () => {
    const unauthorised = await getModels(new Request('http://localhost:3000/api/ai/models'));
    expect(await unauthorised.json()).toMatchObject({ models: [], error: 'codex-access-required' });
    expect(getCodexModelCatalog).not.toHaveBeenCalled();
    vi.stubEnv('XUANSHU_AI_ACCESS_TOKEN', undefined);
    vi.stubEnv('AI_PROVIDER', 'deepseek');
    expect(await (await getModels(new Request('https://example.com/api/ai/models'))).json()).toMatchObject({ defaultProvider: 'deepseek', codexEnabled: false, models: [] });
  });

  it('serves only picker data with no account identity or command path', async () => {
    const response = await getModels(new Request('http://localhost:3000/api/ai/models', { headers: { Cookie: 'xuanshu-ai-access=test-model-token' } }));
    const body = await response.json();
    expect(body.models.map((model: CodexModelOption) => model.id)).toContain('gpt-6-astra');
    expect(Object.keys(body).sort()).toEqual(['codexEnabled', 'deepseekModels', 'defaultModel', 'defaultProvider', 'defaultReasoningEffort', 'localFallback', 'models']);
    expect(response.headers.get('Cache-Control')).toContain('no-store');
  });

  for (const [name, handler, path] of [['紫微', ziwei, '/api/interpret'], ['八字', bazi, '/api/bazi/interpret'], ['合盘', heming, '/api/heming']] as const) {
    it(`${name}: passes the model choice through and labels the actual response`, async () => {
      const response = await handler(request(path));
      expect(response.status).toBe(200);
      expect(response.headers.get('X-AI-Model')).toBe('gpt-6-astra');
      expect(response.headers.get('X-AI-Reasoning-Effort')).toBe('high');
      expect(await response.text()).toContain('[DONE]');
      expect(vi.mocked(runCodexCliChat).mock.calls[0][0].model).toBe('gpt-6-astra');
    });

    it(`${name}: rejects an unavailable model without generating a template`, async () => {
      const response = await handler(request(path, { model: 'not-a-model' }));
      expect(response.status).toBe(400);
      expect(response.headers.get('X-AI-Error')).toBe('model-unavailable');
      expect(response.headers.get('X-AI-Provider')).toBeNull();
      expect(runCodexCliChat).not.toHaveBeenCalled();
    });

    it(`${name}: returns an explicit failure instead of silently falling back`, async () => {
      vi.mocked(runCodexCliChat).mockRejectedValue(new Error('private internal failure'));
      const response = await handler(request(path));
      expect(response.status).toBe(503);
      expect(response.headers.get('X-AI-Error')).toBe('provider-error');
      expect(await response.text()).not.toContain('private internal failure');
    });
  }
});
