import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';

import type { AiMessage } from './openai-compatible';
import { isCodexReasoningEffort, type CodexReasoningEffort } from './model-options';
export type { CodexReasoningEffort } from './model-options';

export interface CodexCliConfig {
  provider: 'codex-cli';
  command: string;
  model: string;
  reasoningEffort: CodexReasoningEffort;
  cwd: string;
  includeUserConfig: boolean;
}

export interface CodexCliRunOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

interface CodexCliAgentMessageEvent {
  type: 'item.completed';
  item?: {
    type?: string;
    text?: string;
  };
}

const DEFAULT_CODEX_TIMEOUT_MS = 120_000;
const DESKTOP_CLI = '/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex';
const LEGACY_CLI = '/Applications/ChatGPT.app/Contents/Resources/codex';

// Discovery and inference must use the same installation and ChatGPT login.
export function resolveCodexCommand(env = process.env, platform = process.platform, installed = existsSync) {
  const configured = env.CODEX_CLI_PATH?.trim() || env.CODEX_COMMAND?.trim();
  if (configured && configured !== LEGACY_CLI && configured !== DESKTOP_CLI) return configured;
  if (platform === 'darwin') {
    if (installed(DESKTOP_CLI)) return DESKTOP_CLI;
    if (installed(LEGACY_CLI)) return LEGACY_CLI;
  }
  return 'codex';
}

const DISABLED_CODEX_FEATURES = [
  'apps',
  'browser_use',
  'browser_use_external',
  'browser_use_full_cdp_access',
  'computer_use',
  'goals',
  'hooks',
  'image_generation',
  'in_app_browser',
  'multi_agent',
  'plugins',
  'shell_snapshot',
  'shell_tool',
  'skill_mcp_dependency_install',
  'standalone_web_search',
  'tool_call_mcp_elicitation',
  'unified_exec',
  'workspace_dependencies',
] as const;

export function normalizeCodexReasoningEffort(input: string | undefined): CodexReasoningEffort {
  return isCodexReasoningEffort(input) ? input : 'high';
}

export class CodexCliError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CodexCliError';
  }
}

export function buildCodexCliPrompt(messages: AiMessage[]) {
  const systemMessages = messages
    .filter(message => message.role === 'system')
    .map(message => message.content.trim())
    .filter(Boolean);
  const chatMessages = messages
    .filter(message => message.role !== 'system')
    .map(message => `${message.role === 'assistant' ? 'assistant' : 'user'}:\n${message.content.trim()}`)
    .filter(Boolean);

  return [
    '你是玄枢命理工作台的智能解读通道，当前通过本机 Codex CLI 被网页后端调用。',
    '只输出给最终用户看的中文解读；不要提及 Codex、CLI、命令行、仓库、文件、工具、实现细节或调试日志。',
    '不要尝试读写文件、运行命令、改代码或调用外部工具；请只根据下方上下文作答。',
    '保持温和、可复核、有边界的表达；不要做医疗、法律、投资、婚恋去留等确定性决策建议。',
    '如果上下文要求 Markdown 分段，请保留 Markdown；回答要像成稿，不要写内部推理过程。',
    systemMessages.length ? `系统要求：\n${systemMessages.join('\n\n')}` : '',
    chatMessages.length ? `对话与命盘上下文：\n${chatMessages.join('\n\n---\n\n')}` : '',
  ].filter(Boolean).join('\n\n---\n\n');
}

export function parseCodexCliJsonLine(line: string) {
  const trimmed = line.trim();
  if (!trimmed.startsWith('{')) return null;

  try {
    const event = JSON.parse(trimmed) as CodexCliAgentMessageEvent;
    if (event.type !== 'item.completed') return null;
    if (event.item?.type !== 'agent_message') return null;
    return typeof event.item.text === 'string' ? event.item.text : null;
  } catch {
    return null;
  }
}

export function splitTextForSse(text: string) {
  const normalized = text.replace(/\r\n/g, '\n');
  const chunks: string[] = [];
  let buffer = '';

  const push = (value: string) => {
    if (!value) return;
    chunks.push(value);
  };

  for (const char of normalized) {
    buffer += char;
    if (buffer.length >= 260 || /[。！？；\n]$/.test(buffer)) {
      push(buffer);
      buffer = '';
    }
  }
  push(buffer);

  return chunks.length ? chunks : [text];
}

export function textToSseStream(text: string, options: CodexCliRunOptions = {}) {
  const encoder = new TextEncoder();
  const chunks = splitTextForSse(text);

  return new ReadableStream<Uint8Array>({
    start(controller) {
      if (options.signal?.aborted) {
        controller.error(options.signal.reason ?? new DOMException('Aborted', 'AbortError'));
        return;
      }

      for (const chunk of chunks) {
        if (options.signal?.aborted) {
          controller.error(options.signal.reason ?? new DOMException('Aborted', 'AbortError'));
          return;
        }
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ delta: { text: chunk } })}\n\n`));
      }
      controller.enqueue(encoder.encode('data: [DONE]\n\n'));
      controller.close();
    },
  });
}

export function buildCodexCliArgs(config: CodexCliConfig) {
  const args = [
    'exec',
    '--json',
    '--ephemeral',
    '--ignore-rules',
    '--skip-git-repo-check',
    '--sandbox',
    'read-only',
    '--color',
    'never',
  ];

  if (!config.includeUserConfig) args.splice(2, 0, '--ignore-user-config');
  for (const feature of DISABLED_CODEX_FEATURES) args.push('--disable', feature);
  args.push('-c', `model_reasoning_effort="${config.reasoningEffort}"`);
  args.push('-m', config.model, '-');
  return args;
}

export function buildCodexChildEnv(source: NodeJS.ProcessEnv = process.env) {
  const allowedKeys = [
    'PATH',
    'HOME',
    'CODEX_HOME',
    'USER',
    'LOGNAME',
    'LANG',
    'LC_ALL',
    'TMPDIR',
    'SSL_CERT_FILE',
    'NODE_EXTRA_CA_CERTS',
  ] as const;
  const env: NodeJS.ProcessEnv = { NODE_ENV: source.NODE_ENV ?? 'production' };

  for (const key of allowedKeys) {
    if (source[key]) env[key] = source[key];
  }
  env.NO_COLOR = '1';
  env.TERM = source.TERM && source.TERM !== 'dumb' ? source.TERM : 'xterm-256color';
  return env;
}

export async function runCodexCliChat(
  config: CodexCliConfig,
  messages: AiMessage[],
  options: CodexCliRunOptions = {},
) {
  options.signal?.throwIfAborted();
  const prompt = buildCodexCliPrompt(messages);
  const timeoutMs = options.timeoutMs && options.timeoutMs > 0 ? options.timeoutMs : DEFAULT_CODEX_TIMEOUT_MS;
  const args = buildCodexCliArgs(config);
  mkdirSync(config.cwd, { recursive: true });

  return new Promise<string>((resolve, reject) => {
    let finalMessage = '';
    let stderrTail = '';
    let stdoutBuffer = '';
    let settled = false;

    const finish = (error: Error | null, value?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      options.signal?.removeEventListener('abort', abortChild);
      if (error) reject(error);
      else resolve(value ?? '');
    };

    const child = spawn(config.command, args, {
      cwd: config.cwd,
      env: buildCodexChildEnv(),
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    const stopChild = () => {
      child.kill('SIGTERM');
      const timer = setTimeout(() => {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      }, 1500);
      timer.unref();
      child.once('close', () => clearTimeout(timer));
    };
    const abortChild = () => {
      stopChild();
      finish(options.signal?.reason instanceof Error
        ? options.signal.reason
        : new DOMException('Aborted', 'AbortError'));
    };

    const timeoutId = setTimeout(() => {
      stopChild();
      finish(new CodexCliError(`Codex CLI timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    if (options.signal?.aborted) {
      abortChild();
      return;
    }
    options.signal?.addEventListener('abort', abortChild, { once: true });

    child.once('error', error => {
      finish(new CodexCliError(`Codex CLI failed to start: ${error.message}`));
    });

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (data: string) => {
      stdoutBuffer += data;
      const lines = stdoutBuffer.split(/\r?\n/);
      stdoutBuffer = lines.pop() ?? '';

      for (const line of lines) {
        const message = parseCodexCliJsonLine(line);
        if (message) finalMessage = message;
      }
    });

    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (data: string) => {
      stderrTail = `${stderrTail}${data}`.slice(-1200);
    });

    child.once('close', code => {
      const tailMessage = parseCodexCliJsonLine(stdoutBuffer);
      if (tailMessage) finalMessage = tailMessage;
      if (settled) return;
      if (code !== 0) {
        finish(new CodexCliError(`Codex CLI exited with code ${code ?? 'unknown'}: ${stderrTail.trim()}`));
        return;
      }
      if (!finalMessage.trim()) {
        finish(new CodexCliError('Codex CLI returned no final message'));
        return;
      }
      finish(null, finalMessage.trim());
    });

    child.stdin.on('error', () => {
      if (settled) return;
      stopChild();
      finish(new CodexCliError('Codex CLI input unavailable'));
    });
    child.stdin.end(prompt);
  });
}
