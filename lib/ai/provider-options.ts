export const AI_PROVIDER_CHOICES = [
  {
    id: 'codex',
    label: 'GPT',
    shortLabel: 'GPT',
    hint: '使用本机 ChatGPT 登录态',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    shortLabel: 'DeepSeek',
    hint: '使用此站点配置的 DeepSeek',
  },
] as const;

export const AI_PROVIDER_STORAGE_KEY = 'xuanshu-ai-provider';

export type AiProviderChoice = (typeof AI_PROVIDER_CHOICES)[number]['id'];

const CODEX_PROVIDER_ALIASES = new Set(['codex', 'codex-cli', 'openai-codex']);

export function isCodexProvider(provider: string | undefined) {
  return provider ? CODEX_PROVIDER_ALIASES.has(provider.toLowerCase()) : false;
}

export function normalizeAiProviderChoice(input: unknown): AiProviderChoice | undefined {
  if (typeof input !== 'string') return undefined;
  const normalized = input.toLowerCase();
  if (isCodexProvider(normalized)) return 'codex';
  return AI_PROVIDER_CHOICES.find(choice => choice.id === normalized)?.id;
}

export function getAiProviderChoice(input: unknown, fallback: AiProviderChoice = 'codex') {
  return normalizeAiProviderChoice(input) ?? fallback;
}

export const DEFAULT_AI_PROVIDER_CHOICE = getAiProviderChoice(
  process.env.NEXT_PUBLIC_AI_PROVIDER,
);

export function getAiProviderLabel(provider: string | undefined) {
  if (isCodexProvider(provider)) return 'GPT';
  if (provider?.startsWith('gpt-')) return provider.replace(/^gpt-/, 'GPT-')
    .replace(/-(astra|sol|luna|terra)$/i, (_, name: string) => ' ' + name[0].toUpperCase() + name.slice(1));
  if (provider === 'deepseek-flash' || provider === 'deepseek-v4-flash') return 'DeepSeek Flash';
  if (provider === 'deepseek-v4-pro') return 'DeepSeek V4 Pro';
  return AI_PROVIDER_CHOICES.find(choice => choice.id === provider)?.label ?? provider ?? '';
}
