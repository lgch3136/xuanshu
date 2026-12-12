import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { createInterface } from 'node:readline';
import { buildCodexChildEnv, resolveCodexCommand } from './codex-cli';
import { isCodexReasoningEffort, type CodexModelOption, type CodexReasoningEffort } from './model-options';

export class AiModelSelectionError extends Error {
  constructor(public code: string, public status = 400) {
    super(code);
    this.name = 'AiModelSelectionError';
  }
}

interface CodexCatalog {
  models: CodexModelOption[];
  authenticated: boolean;
}

export function parseCodexModels(value: unknown): CodexModelOption[] {
  if (!Array.isArray(value)) return [];
  const result: CodexModelOption[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object' || entry.hidden === true) continue;
    const id = entry.model ?? entry.id;
    if (typeof id !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,99}$/.test(id)) continue;
    if (result.some(model => model.id === id)) continue;
    if (Array.isArray(entry.inputModalities) && !entry.inputModalities.includes('text')) continue;
    const efforts: CodexReasoningEffort[] = Array.isArray(entry.supportedReasoningEfforts)
      ? [...new Set<CodexReasoningEffort>(entry.supportedReasoningEfforts
        .map((option: { reasoningEffort?: unknown } | null) => option?.reasoningEffort)
        .filter(isCodexReasoningEffort))]
      : [];
    if (!efforts.length) continue;
    result.push({
      id,
      label: typeof entry.displayName === 'string' ? entry.displayName.slice(0, 100) : id,
      efforts,
      defaultEffort: efforts.includes(entry.defaultReasoningEffort) ? entry.defaultReasoningEffort : efforts[0],
      isDefault: entry.isDefault === true,
    });
  }
  return result;
}

// Query Codex's own picker catalog; never read auth files or expose account details.
export function readCodexModelCatalog(): Promise<CodexCatalog> {
  return new Promise((resolve, reject) => {
    const command = resolveCodexCommand();
    const child = spawn(command, ['app-server', '--listen', 'stdio://'], {
      cwd: tmpdir(), env: buildCodexChildEnv(), stdio: ['pipe', 'pipe', 'pipe'],
    });
    let settled = false;
    let authenticated = false;
    const entries: unknown[] = [];
    const cursors = new Set<string>();
    const lines = createInterface({ input: child.stdout });
    const finish = (error?: AiModelSelectionError) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      lines.close();
      child.stdin.end();
      child.kill('SIGTERM');
      const killTimer = setTimeout(() => { if (child.exitCode === null) child.kill('SIGKILL'); }, 1000);
      killTimer.unref();
      if (error) reject(error);
      else {
        const models = parseCodexModels(entries);
        if (!models.length) reject(new AiModelSelectionError('model-catalog-unavailable', 503));
        else resolve({ models, authenticated });
      }
    };
    const timer = setTimeout(() => finish(new AiModelSelectionError('model-catalog-unavailable', 503)), 15_000);
    const send = (method: string, id?: number, params: unknown = {}) => {
      if (!settled) child.stdin.write(`${JSON.stringify({ method, id, params })}\n`);
    };
    child.once('error', () => finish(new AiModelSelectionError('model-catalog-unavailable', 503)));
    child.once('close', () => finish(new AiModelSelectionError('model-catalog-unavailable', 503)));
    child.stdin.on('error', () => finish(new AiModelSelectionError('model-catalog-unavailable', 503)));
    child.stderr.resume();
    let received = 0;
    lines.on('line', line => {
      received += line.length;
      if (received > 1_000_000) { finish(new AiModelSelectionError('model-catalog-unavailable', 503)); return; }
      let message;
      try { message = JSON.parse(line); } catch { return; }
      if (message.error && typeof message.id === 'number') {
        finish(new AiModelSelectionError('model-catalog-unavailable', 503)); return;
      }
      if (message.id === 0) {
        send('initialized');
        send('account/read', 1, { refreshToken: false });
      } else if (message.id === 1) {
        authenticated = ['chatgpt', 'chatgptAuthTokens'].includes(message.result?.account?.type);
        if (!authenticated) { finish(new AiModelSelectionError('codex-login-required', 503)); return; }
        send('model/list', 2, { includeHidden: false, limit: 100 });
      } else if (message.id === 2) {
        if (Array.isArray(message.result?.data)) entries.push(...message.result.data);
        const cursor = message.result?.nextCursor;
        if (typeof cursor === 'string' && cursor) {
          if (cursors.has(cursor) || cursors.size >= 5) {
            finish(new AiModelSelectionError('model-catalog-unavailable', 503)); return;
          }
          cursors.add(cursor);
          send('model/list', 2, { includeHidden: false, limit: 100, cursor });
        } else {
          finish(entries.length ? undefined : new AiModelSelectionError('model-catalog-unavailable', 503));
        }
      }
    });
    send('initialize', 0, { clientInfo: { name: 'xuanshu_models', version: '1.0.0' } });
  });
}

let cached: { value: CodexCatalog; expires: number; fetchedAt: number; key: string } | undefined;
let pending: Promise<CodexCatalog> | undefined;

export function getCodexModelCatalog(refresh = false) {
  const key = [resolveCodexCommand(), process.env.CODEX_HOME].join('|');
  if (cached?.key === key && cached.expires > Date.now()
    && (!refresh || Date.now() - cached.fetchedAt < 5000)) return Promise.resolve(cached.value);
  if (pending) return pending;
  pending = readCodexModelCatalog().then(value => {
    cached = { value, expires: Date.now() + 5 * 60_000, fetchedAt: Date.now(), key };
    return value;
  }).finally(() => { pending = undefined; });
  return pending;
}

export function defaultCodexSelection(models: CodexModelOption[]) {
  const preferredModel = process.env.CODEX_MODEL?.trim() || process.env.CODEX_CLI_MODEL?.trim();
  const model = models.find(item => item.id === preferredModel) ?? models.find(item => item.isDefault) ?? models[0];
  if (!model) throw new AiModelSelectionError('model-catalog-unavailable', 503);
  const effort = process.env.CODEX_REASONING_EFFORT || process.env.CODEX_MODEL_REASONING_EFFORT || 'high';
  return { model: model.id, reasoningEffort: isCodexReasoningEffort(effort) && model.efforts.includes(effort) ? effort : model.defaultEffort };
}

export function validateCodexSelection(models: CodexModelOption[], model?: unknown, effort?: unknown) {
  const defaults = defaultCodexSelection(models);
  const selected = models.find(item => item.id === (model === undefined ? defaults.model : model));
  if (!selected) throw new AiModelSelectionError('model-unavailable');
  const reasoningEffort = effort === undefined
    ? selected.efforts.includes(defaults.reasoningEffort) ? defaults.reasoningEffort : selected.defaultEffort
    : effort;
  if (!isCodexReasoningEffort(reasoningEffort) || !selected.efforts.includes(reasoningEffort)) {
    throw new AiModelSelectionError('reasoning-unavailable');
  }
  return { model: selected.id, reasoningEffort };
}
