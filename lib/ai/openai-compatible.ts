import { tmpdir } from 'node:os';
import path from 'node:path';

import {
  normalizeCodexReasoningEffort,
  resolveCodexCommand,
  runCodexCliChat,
  textToSseStream,
  type CodexCliConfig,
  type CodexReasoningEffort,
} from './codex-cli';
import { isCodexProvider, type AiProviderChoice } from './provider-options';
import { getCodexModelCatalog, validateCodexSelection } from './codex-models';
import { configuredDeepSeekModel, DEEPSEEK_API_BASE, DEEPSEEK_FLASH_MODEL, validateDeepSeekSelection } from './deepseek-models';
import { IncompleteSseEventError, readSseMessages } from './sse-client';

export interface AiRuntimeConfig {
  provider: string;
  apiKey?: string;
  baseUrl?: string;
  model: string;
  reasoningEffort?: CodexReasoningEffort;
  transport: 'openai-compatible' | 'codex-cli';
}

export interface AiMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AiStreamResult {
  stream: ReadableStream<Uint8Array>;
  provider: string;
  model: string;
  reasoningEffort?: CodexReasoningEffort;
}

export interface AiStreamOptions {
  allowDeepSeekAlternates?: boolean;
  provider?: AiProviderChoice;
  model?: unknown;
  reasoningEffort?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export class AiProviderTimeoutError extends Error {
  constructor(timeoutMs: number, public readonly phase: 'headers' | 'idle' | 'total' = 'headers') {
    super(`AI provider timed out after ${timeoutMs}ms`);
    this.name = 'AiProviderTimeoutError';
  }
}

export function isAiProviderTimeoutError(error: unknown) {
  return error instanceof AiProviderTimeoutError
    || (error instanceof Error && error.name === 'AiProviderTimeoutError');
}

const PROVIDER_DEFAULTS: Record<string, { key: string; baseUrl: string; model: string }> = {
  deepseek: {
    key: 'DEEPSEEK_API_KEY',
    baseUrl: DEEPSEEK_API_BASE,
    model: DEEPSEEK_FLASH_MODEL,
  },
  openai: {
    key: 'OPENAI_API_KEY',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
  kimi: {
    key: 'KIMI_API_KEY',
    baseUrl: 'https://api.moonshot.cn/v1',
    model: 'moonshot-v1-8k',
  },
};

function readCodexConfig(): AiRuntimeConfig {
  return {
    provider: 'codex-cli',
    transport: 'codex-cli',
    model: process.env.CODEX_MODEL?.trim() || process.env.CODEX_CLI_MODEL?.trim() || 'auto',
    reasoningEffort: normalizeCodexReasoningEffort(
      process.env.CODEX_REASONING_EFFORT?.trim() || process.env.CODEX_MODEL_REASONING_EFFORT?.trim(),
    ),
    baseUrl: '',
    apiKey: '',
  };
}

function readProviderConfig(provider: string): AiRuntimeConfig | null {
  const normalized = provider.toLowerCase();
  if (isCodexProvider(normalized)) return readCodexConfig();

  const preset = PROVIDER_DEFAULTS[normalized];
  const prefix = normalized.toUpperCase().replace(/[^A-Z0-9]/g, '_');
  const keyName = preset?.key ?? `${prefix}_API_KEY`;
  const apiKey = process.env[keyName];
  if (!apiKey) return null;

  return {
    provider: normalized,
    apiKey,
    baseUrl: (process.env[`${prefix}_BASE_URL`] ?? preset?.baseUrl ?? '').replace(/\/$/, ''),
    model: normalized === 'deepseek' ? configuredDeepSeekModel() : process.env[`${prefix}_MODEL`] ?? preset?.model ?? '',
    transport: 'openai-compatible',
  };
}

export function getAiRuntimeConfig(provider?: AiProviderChoice): AiRuntimeConfig | null {
  if (provider) return readProviderConfig(provider);

  const explicitProvider = process.env.AI_PROVIDER?.trim();
  if (explicitProvider) return readProviderConfig(explicitProvider);

  for (const provider of ['deepseek', 'openai', 'kimi']) {
    const config = readProviderConfig(provider);
    if (config) return config;
  }

  return null;
}

function makeAbortController(options: AiStreamOptions) {
  const requestController = new AbortController();
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const abortFromParent = () => {
    requestController.abort(options.signal?.reason ?? new DOMException('Aborted', 'AbortError'));
  };

  if (options.signal?.aborted) abortFromParent();
  else options.signal?.addEventListener('abort', abortFromParent, { once: true });

  if (options.timeoutMs && options.timeoutMs > 0) {
    timeoutId = setTimeout(() => {
      requestController.abort(new AiProviderTimeoutError(options.timeoutMs ?? 0));
    }, options.timeoutMs);
  }

  const clearResponseTimeout = () => {
    if (!timeoutId) return;
    clearTimeout(timeoutId);
    timeoutId = undefined;
  };

  return {
    requestController,
    clearResponseTimeout,
    cleanup() {
      clearResponseTimeout();
      options.signal?.removeEventListener('abort', abortFromParent);
    },
  };
}

async function requestChatCompletions(config: AiRuntimeConfig, messages: AiMessage[], options: AiStreamOptions) {
  if (!config.apiKey || !config.baseUrl) throw new Error('AI provider config is incomplete');
  const { requestController, clearResponseTimeout, cleanup } = makeAbortController(options);
  const isDeepSeekV4 = config.provider === 'deepseek' && !!config.reasoningEffort;
  const configuredMaxTokens = Number(process.env.DEEPSEEK_MAX_TOKENS);
  const maxTokens = isDeepSeekV4
    ? Number.isFinite(configuredMaxTokens) && configuredMaxTokens >= 2048
      ? Math.min(Math.floor(configuredMaxTokens), 32_768)
      : 32_768
    : 1800;
  const body: Record<string, unknown> = {
    model: config.model,
    messages,
    stream: true,
    max_tokens: maxTokens,
  };
  if (isDeepSeekV4) {
    body.thinking = { type: 'enabled' };
    body.reasoning_effort = config.reasoningEffort;
  } else {
    body.temperature = 0.72;
  }

  try {
    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
      signal: requestController.signal,
      body: JSON.stringify(body),
    });
    // The short connection deadline must not cap thinking or answer generation.
    clearResponseTimeout();
    return { response, requestController, cleanup };
  } catch (error) {
    const abortReason = requestController.signal.reason;
    cleanup();
    if (isAiProviderTimeoutError(abortReason)) throw abortReason;
    throw error;
  }
}

function getCodexTimeoutMs(options: AiStreamOptions, effort?: CodexReasoningEffort) {
  if (options.timeoutMs && options.timeoutMs > 0) return options.timeoutMs;
  const parsed = Number(process.env.CODEX_CLI_TIMEOUT_MS);
  if (Number.isFinite(parsed) && parsed > 0) return Math.min(parsed, 900_000);
  return effort === 'ultra' || effort === 'max' ? 600_000 : 240_000;
}

function toCodexCliConfig(config: AiRuntimeConfig): CodexCliConfig {
  return {
    provider: 'codex-cli',
    command: resolveCodexCommand(),
    model: config.model,
    reasoningEffort: config.reasoningEffort ?? 'high',
    cwd: process.env.CODEX_CLI_CWD?.trim() || path.join(tmpdir(), 'xuanshu-ai-sandbox'),
    includeUserConfig: process.env.CODEX_CLI_INCLUDE_USER_CONFIG === '1',
  };
}

function extractProviderDelta(parsed: Record<string, unknown>) {
  const event = parsed as {
    type?: string;
    delta?: string | { text?: string };
    choices?: {
      delta?: { content?: string | null; reasoning_content?: string | null };
      message?: { content?: string | null; reasoning_content?: string | null };
      finish_reason?: string | null;
    }[];
    output_text?: string;
  };
  if ((event.type !== undefined && typeof event.type !== 'string')
    || event.type === 'response.failed' || event.type === 'response.incomplete' || event.type === 'error') {
    throw new IncompleteSseEventError();
  }
  if (event.type === 'response.output_text.delta') {
    if (typeof event.delta !== 'string') throw new IncompleteSseEventError();
    return { text: event.delta, reasoning: false };
  }
  if (typeof event.delta === 'object' && typeof event.delta?.text === 'string') {
    return { text: event.delta.text, reasoning: false };
  }
  if (typeof event.output_text === 'string') return { text: event.output_text, reasoning: false };
  if (!Array.isArray(event.choices)) {
    if (event.type?.startsWith('response.') || (parsed.usage && event.delta == null && event.output_text == null)) return;
    throw new IncompleteSseEventError();
  }
  // Usage-only frames have no choices. Role-only and final deltas can be empty.
  if (!event.choices.length) return;
  const choice = event.choices[0];
  const part = choice?.delta ?? choice?.message;
  if (part == null && !choice?.finish_reason) throw new IncompleteSseEventError();
  const text = choice.delta?.content ?? choice.message?.content ?? '';
  const reasoning = choice.delta?.reasoning_content ?? choice.message?.reasoning_content ?? '';
  if ((part != null && (typeof part !== 'object' || Array.isArray(part)))
    || (choice.finish_reason != null && typeof choice.finish_reason !== 'string')
    || typeof text !== 'string' || typeof reasoning !== 'string') throw new IncompleteSseEventError();
  return { text, reasoning: Boolean(reasoning), finishReason: choice.finish_reason };
}

function toClientStream(
  body: ReadableStream<Uint8Array>,
  effort: CodexReasoningEffort | undefined,
  requestController: AbortController,
  cleanupRequest: () => void,
) {
  const encoder = new TextEncoder();
  const { signal } = requestController;
  const extended = effort === 'max' || effort === 'ultra';
  const idleMs = extended ? 180_000 : 120_000;
  const totalMs = extended ? 30 * 60_000 : 15 * 60_000;
  let idleTimer: ReturnType<typeof setTimeout>;
  let totalTimer: ReturnType<typeof setTimeout>;
  let cancelled = false;

  const resetIdle = () => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => requestController.abort(new AiProviderTimeoutError(idleMs, 'idle')), idleMs);
  };
  const cleanup = () => {
    clearTimeout(idleTimer);
    clearTimeout(totalTimer);
    cleanupRequest();
  };

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let lastKeepAliveAt = -Infinity;
      totalTimer = setTimeout(() => requestController.abort(new AiProviderTimeoutError(totalMs, 'total')), totalMs);
      resetIdle();
      try {
        const finished = await readSseMessages(body, message => {
          if (message.error) throw new Error('AI provider returned an error event');
          const delta = extractProviderDelta(message);
          if (!delta) return;
          // Private reasoning counts as progress; transport heartbeats do not.
          if (delta.text || delta.reasoning) resetIdle();
          if (delta.text) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ delta: { text: delta.text } })}\n\n`));
          } else if (delta.reasoning && Date.now() - lastKeepAliveAt >= 2000) {
            lastKeepAliveAt = Date.now();
            controller.enqueue(encoder.encode(': thinking\n\n'));
          }
          if (delta.finishReason && delta.finishReason !== 'stop') throw new IncompleteSseEventError();
        }, signal);
        if (cancelled) return;
        signal.throwIfAborted();
        if (!finished) throw new Error('AI provider stream ended before completion');
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      } catch (error) {
        if (cancelled) return;
        if (!signal.aborted && error instanceof IncompleteSseEventError) {
          // Erroring a stream discards queued text. Preserve it with a terminal
          // error frame instead, without forwarding the provider's raw data.
          controller.enqueue(encoder.encode('data: {"error":"incomplete"}\n\n'));
          controller.close();
        } else {
          controller.error(signal.reason ?? error);
        }
      } finally {
        cleanup();
      }
    },
    cancel(reason) {
      cancelled = true;
      cleanup();
      requestController.abort(reason);
    },
  });
}

export async function streamOpenAICompatibleChat(
  messages: AiMessage[],
  options: AiStreamOptions = {},
): Promise<AiStreamResult | null> {
  const config = getAiRuntimeConfig(options.provider);
  if (!config || !config.model) return null;

  if (config.transport === 'codex-cli') {
    const catalog = await getCodexModelCatalog();
    const selection = validateCodexSelection(catalog.models, options.model, options.reasoningEffort);
    Object.assign(config, selection);
    const text = await runCodexCliChat(toCodexCliConfig(config), messages, {
      ...options,
      timeoutMs: getCodexTimeoutMs(options, selection.reasoningEffort),
    });
    return {
      stream: textToSseStream(text, options),
      provider: config.provider,
      model: config.model,
      reasoningEffort: selection.reasoningEffort,
    };
  }

  if (!config.baseUrl) return null;

  if (config.provider === 'deepseek') {
    Object.assign(config, validateDeepSeekSelection(options.allowDeepSeekAlternates === true, options.model, options.reasoningEffort));
  }
  const request = await requestChatCompletions(config, messages, options);
  const { response } = request;

  if (!response.ok || !response.body) {
    request.cleanup();
    void response.body?.cancel().catch(() => undefined);
    request.requestController.abort();
    throw new Error(`AI provider failed: ${response.status}`);
  }

  const stream = toClientStream(response.body, config.reasoningEffort, request.requestController, request.cleanup);

  return { stream, provider: config.provider, model: config.model, reasoningEffort: config.reasoningEffort };
}
