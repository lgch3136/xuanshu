import { describe, expect, it, vi } from 'vitest';

import { GET as grantAiAccess } from '../app/api/ai/access/route';
import { POST as postZiweiInterpret } from '../app/api/interpret/route';
import {
  buildCodexChildEnv,
  buildCodexCliArgs,
  buildCodexCliPrompt,
  parseCodexCliJsonLine,
  splitTextForSse,
} from '../lib/ai/codex-cli';
import { getAiRuntimeConfig, streamOpenAICompatibleChat } from '../lib/ai/openai-compatible';
import { getAiProviderChoice, getAiProviderLabel } from '../lib/ai/provider-options';
import { withAiRequestGuard } from '../lib/ai/request-guard';
import { readTextEventStream } from '../lib/ai/sse-client';

describe('Codex CLI AI provider', () => {
  it('uses the deployment default only when no valid saved provider exists', () => {
    expect(getAiProviderChoice(undefined, 'deepseek')).toBe('deepseek');
    expect(getAiProviderChoice('deepseek', 'codex')).toBe('deepseek');
    expect(getAiProviderChoice('codex', 'deepseek')).toBe('codex');
    expect(getAiProviderChoice('unknown-provider', 'deepseek')).toBe('deepseek');
  });

  it('recognizes codex as a local CLI provider without requiring an API key', () => {
    const previousProvider = process.env.AI_PROVIDER;
    const previousModel = process.env.CODEX_MODEL;
    const previousReasoning = process.env.CODEX_REASONING_EFFORT;
    const previousDeepSeekKey = process.env.DEEPSEEK_API_KEY;

    process.env.AI_PROVIDER = 'codex';
    process.env.CODEX_MODEL = 'gpt-5.6-sol';
    process.env.CODEX_REASONING_EFFORT = 'high';
    delete process.env.DEEPSEEK_API_KEY;

    try {
      expect(getAiRuntimeConfig()).toMatchObject({
        provider: 'codex-cli',
        transport: 'codex-cli',
        model: 'gpt-5.6-sol',
        reasoningEffort: 'high',
      });
    } finally {
      if (previousProvider === undefined) delete process.env.AI_PROVIDER;
      else process.env.AI_PROVIDER = previousProvider;
      if (previousModel === undefined) delete process.env.CODEX_MODEL;
      else process.env.CODEX_MODEL = previousModel;
      if (previousReasoning === undefined) delete process.env.CODEX_REASONING_EFFORT;
      else process.env.CODEX_REASONING_EFFORT = previousReasoning;
      if (previousDeepSeekKey === undefined) delete process.env.DEEPSEEK_API_KEY;
      else process.env.DEEPSEEK_API_KEY = previousDeepSeekKey;
    }
  });

  it('uses the stable official DeepSeek Flash id rather than a dated model name', () => {
    const previousKey = process.env.DEEPSEEK_API_KEY;
    const previousModel = process.env.DEEPSEEK_MODEL;
    process.env.DEEPSEEK_API_KEY = 'test-key';
    delete process.env.DEEPSEEK_MODEL;

    try {
      expect(getAiRuntimeConfig('deepseek')).toMatchObject({
        provider: 'deepseek',
        model: 'deepseek-flash',
        transport: 'openai-compatible',
      });
    } finally {
      if (previousKey === undefined) delete process.env.DEEPSEEK_API_KEY;
      else process.env.DEEPSEEK_API_KEY = previousKey;
      if (previousModel === undefined) delete process.env.DEEPSEEK_MODEL;
      else process.env.DEEPSEEK_MODEL = previousModel;
    }
  });

  it('does not assign a release date to historical responses without a version label', () => {
    expect(getAiProviderLabel('deepseek')).toBe('DeepSeek');
    expect(getAiProviderLabel('deepseek-flash')).toBe('DeepSeek Flash');
    expect(getAiProviderLabel('deepseek-v4-flash')).toBe('DeepSeek Flash');
    expect(getAiProviderLabel('deepseek-v4-pro')).toBe('DeepSeek V4 Pro');
  });

  it('extracts only final Codex agent messages from JSONL output', () => {
    expect(parseCodexCliJsonLine('Reading additional input from stdin...')).toBeNull();
    expect(parseCodexCliJsonLine('{"type":"turn.started"}')).toBeNull();
    expect(parseCodexCliJsonLine(JSON.stringify({
      type: 'item.completed',
      item: { type: 'agent_message', text: '玄枢解读完成。' },
    }))).toBe('玄枢解读完成。');
  });

  it('builds a user-facing prompt that forbids implementation details', () => {
    const prompt = buildCodexCliPrompt([
      { role: 'system', content: '输出 Markdown。' },
      { role: 'user', content: '请看事业财运。' },
    ]);

    expect(prompt).toContain('只输出给最终用户看的中文解读');
    expect(prompt).toContain('不要提及 Codex、CLI、命令行、仓库、文件、工具、实现细节');
    expect(prompt).toContain('输出 Markdown。');
    expect(prompt).toContain('请看事业财运。');
  });

  it('splits Codex final text into paragraph-sized SSE chunks', () => {
    const chunks = splitTextForSse('第一段说明。第二段提醒！第三段继续；结尾。');

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.join('')).toBe('第一段说明。第二段提醒！第三段继续；结尾。');
  });

  it('starts Codex with tools disabled and without server secrets', () => {
    const args = buildCodexCliArgs({
      provider: 'codex-cli',
      command: 'codex',
      model: 'gpt-5.6-sol',
      reasoningEffort: 'high',
      cwd: '/tmp/xuanshu-ai-test',
      includeUserConfig: false,
    });
    const env = buildCodexChildEnv({
      NODE_ENV: 'test',
      PATH: '/usr/bin',
      HOME: '/tmp/home',
      OPENAI_API_KEY: 'must-not-leak',
      DEEPSEEK_API_KEY: 'must-not-leak',
      XUANSHU_AI_ACCESS_TOKEN: 'must-not-leak',
    });

    for (const feature of ['shell_tool', 'unified_exec', 'browser_use', 'apps', 'multi_agent']) {
      expect(args).toContain(feature);
    }
    expect(args).toContain('--ignore-user-config');
    expect(args).toContain('read-only');
    expect(args).toContain('model_reasoning_effort="high"');
    expect(env).toMatchObject({ NODE_ENV: 'test', PATH: '/usr/bin', HOME: '/tmp/home' });
    expect(env).not.toHaveProperty('OPENAI_API_KEY');
    expect(env).not.toHaveProperty('DEEPSEEK_API_KEY');
    expect(env).not.toHaveProperty('XUANSHU_AI_ACCESS_TOKEN');
  });

  it('reads CRLF, multiline data and an unterminated final SSE event', async () => {
    const encoder = new TextEncoder();
    const chunks = [
      'data: {"delta":\r\ndata: {"text":"第一段"}}\r\n\r\n',
      'data: {"delta":{"text":"尾段"}}',
    ];
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
        controller.close();
      },
    });
    const received: string[] = [];

    await readTextEventStream(stream, text => received.push(text));

    expect(received).toEqual(['第一段', '尾段']);
  });

  it('uses the provider timeout only while waiting for response headers', async () => {
    const previousKey = process.env.DEEPSEEK_API_KEY;
    const originalFetch = globalThis.fetch;
    process.env.DEEPSEEK_API_KEY = 'test-key';

    globalThis.fetch = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      const signal = init?.signal;
      const encoder = new TextEncoder();
      return Promise.resolve(new Response(new ReadableStream<Uint8Array>({
        start(controller) {
          const timer = setTimeout(() => {
            controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"完整长回答"}}]}\n\n'));
            controller.enqueue(encoder.encode('data: [DONE]\n\n'));
            controller.close();
          }, 25);
          signal?.addEventListener('abort', () => {
            clearTimeout(timer);
            controller.error(signal.reason);
          }, { once: true });
        },
      }), { status: 200 }));
    }) as typeof fetch;

    try {
      const result = await streamOpenAICompatibleChat(
        [{ role: 'user', content: '请完整回答' }],
        { provider: 'deepseek', timeoutMs: 5 },
      );
      const received: string[] = [];
      if (!result) throw new Error('missing stream result');
      await readTextEventStream(result.stream, text => received.push(text));

      expect(received).toEqual(['完整长回答']);
    } finally {
      globalThis.fetch = originalFetch;
      vi.restoreAllMocks();
      if (previousKey === undefined) delete process.env.DEEPSEEK_API_KEY;
      else process.env.DEEPSEEK_API_KEY = previousKey;
    }
  });

  it.each(['deepseek-flash', 'deepseek-v4-pro', 'deepseek-v4-flash'])('requests %s Max thinking with the configured budget and private reasoning', async model => {
    const previousKey = process.env.DEEPSEEK_API_KEY;
    const previousModel = process.env.DEEPSEEK_MODEL;
    const previousEffort = process.env.DEEPSEEK_REASONING_EFFORT;
    const previousMaxTokens = process.env.DEEPSEEK_MAX_TOKENS;
    const originalFetch = globalThis.fetch;
    process.env.DEEPSEEK_API_KEY = 'test-key';
    process.env.DEEPSEEK_MODEL = model;
    process.env.DEEPSEEK_REASONING_EFFORT = 'max';
    process.env.DEEPSEEK_MAX_TOKENS = '32768';
    const encoder = new TextEncoder();
    let requestBody: Record<string, unknown> | undefined;

    globalThis.fetch = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return Promise.resolve(new Response(new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(encoder.encode(
            `data: ${JSON.stringify({ model, choices: [{ delta: { reasoning_content: '内部思考' } }] })}\n\n`,
          ));
          controller.enqueue(encoder.encode(
            `data: ${JSON.stringify({ model, choices: [{ delta: { content: '最终解读' } }] })}\n\n`,
          ));
          controller.enqueue(encoder.encode('data: [DONE]\n\n'));
          controller.close();
        },
      }), { status: 200 }));
    }) as typeof fetch;

    try {
      const result = await streamOpenAICompatibleChat(
        [{ role: 'user', content: '请分析' }],
        { provider: 'deepseek', timeoutMs: 1000 },
      );
      if (!result) throw new Error('missing stream result');
      const raw = await new Response(result.stream).text();
      const received: string[] = [];
      await readTextEventStream(new Response(raw).body!, text => received.push(text));

      expect(requestBody).toMatchObject({
        model,
        stream: true,
        max_tokens: 32768,
        thinking: { type: 'enabled' },
        reasoning_effort: 'max',
      });
      expect(requestBody).not.toHaveProperty('temperature');
      expect(result.model).toBe(model);
      expect(raw).toContain(': thinking');
      expect(raw).not.toContain('内部思考');
      expect(received).toEqual(['最终解读']);
    } finally {
      globalThis.fetch = originalFetch;
      vi.restoreAllMocks();
      if (previousKey === undefined) delete process.env.DEEPSEEK_API_KEY;
      else process.env.DEEPSEEK_API_KEY = previousKey;
      if (previousModel === undefined) delete process.env.DEEPSEEK_MODEL;
      else process.env.DEEPSEEK_MODEL = previousModel;
      if (previousEffort === undefined) delete process.env.DEEPSEEK_REASONING_EFFORT;
      else process.env.DEEPSEEK_REASONING_EFFORT = previousEffort;
      if (previousMaxTokens === undefined) delete process.env.DEEPSEEK_MAX_TOKENS;
      else process.env.DEEPSEEK_MAX_TOKENS = previousMaxTokens;
    }
  });

  it('accepts the browser host header while still requiring the Codex access cookie', async () => {
    const previousToken = process.env.XUANSHU_AI_ACCESS_TOKEN;
    process.env.XUANSHU_AI_ACCESS_TOKEN = 'local-test-token';
    try {
      const allowed = await withAiRequestGuard(
        new Request('http://0.0.0.0:3000/api/interpret', {
          method: 'POST',
          headers: {
            Host: 'localhost:3000',
            Origin: 'http://localhost:3000',
            Cookie: 'xuanshu-ai-access=local-test-token',
          },
        }),
        'codex',
        async () => 'ok',
      );
      const denied = await withAiRequestGuard(
        new Request('http://0.0.0.0:3000/api/interpret', {
          method: 'POST',
          headers: { Host: 'localhost:3000', Origin: 'http://localhost:3000' },
        }),
        'codex',
        async () => 'should-not-run',
      );

      expect(allowed).toEqual({ value: 'ok' });
      expect('error' in denied && denied.error.headers.get('X-AI-Error')).toBe('codex-access-required');
    } finally {
      if (previousToken === undefined) delete process.env.XUANSHU_AI_ACCESS_TOKEN;
      else process.env.XUANSHU_AI_ACCESS_TOKEN = previousToken;
    }
  });

  it('redirects the AI access link back to the host the user opened', async () => {
    const previousToken = process.env.XUANSHU_AI_ACCESS_TOKEN;
    process.env.XUANSHU_AI_ACCESS_TOKEN = 'redirect-test-token';
    try {
      const response = await grantAiAccess(new Request(
        'http://0.0.0.0:3000/api/ai/access?token=redirect-test-token&next=%2Fbazi%3Fy%3D1990',
        { headers: { Host: 'localhost:3000' } },
      ));
      const blockedOpenRedirect = await grantAiAccess(new Request(
        'http://0.0.0.0:3000/api/ai/access?token=redirect-test-token&next=%2F%2Fexample.com',
        { headers: { Host: '192.168.2.6:3000' } },
      ));

      expect(response.status).toBe(307);
      const location = response.headers.get('Location') ?? '';
      const fallback = blockedOpenRedirect.headers.get('Location') ?? '';
      expect(location).toBe('/bazi?y=1990');
      expect(fallback).toBe('/');
      for (const origin of ['http://localhost:3000', 'http://192.168.2.6:3000']) {
        const openedUrl = new URL('/api/ai/access', origin);
        expect(new URL(location, openedUrl).href).toBe(`${origin}/bazi?y=1990`);
        expect(new URL(fallback, openedUrl).href).toBe(`${origin}/`);
      }
    } finally {
      if (previousToken === undefined) delete process.env.XUANSHU_AI_ACCESS_TOKEN;
      else process.env.XUANSHU_AI_ACCESS_TOKEN = previousToken;
    }
  });

  it('keeps the selected da xian and liu nian in the server-validated fallback context', async () => {
    const previousFallback = process.env.AI_ALLOW_LOCAL_FALLBACK;
    process.env.AI_ALLOW_LOCAL_FALLBACK = '1';
    const previousDeepSeekKey = process.env.DEEPSEEK_API_KEY;
    delete process.env.DEEPSEEK_API_KEY;
    try {
      const response = await postZiweiInterpret(new Request('http://localhost:3000/api/interpret', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Host: 'localhost:3000',
          Origin: 'http://localhost:3000',
        },
        body: JSON.stringify({
          birthInfo: { year: 1987, month: 7, day: 10, hour: 8, gender: 'male' },
          provider: 'deepseek',
          messages: [{ role: 'user', content: '请看当前事业主题' }],
          readingContext: {
            view: 'hecan',
            selectedDaXianIndex: 4,
            liunianYear: 2035,
          },
        }),
      }));
      const chunks: string[] = [];
      if (!response.body) throw new Error('missing fallback stream');
      await readTextEventStream(response.body, chunk => chunks.push(chunk));

      expect(response.status).toBe(200);
      expect(response.headers.get('X-AI-Provider')).toBe('local-fallback');
      const text = chunks.join('');
      expect(text).toContain('44–53岁大限');
      expect(text).toContain('2035年流年');
      expect(text).toContain('【大限层】');
      expect(text).toContain('【流年层】');
      expect(text).toContain('叠到本命');
      expect(text).toContain('四化：');
      expect(text).toContain('大限运曜落点：');
      expect(text).toContain('流年动态曜落点：');
      expect(text).toContain('【三盘合参次序】');
    } finally {
      if (previousFallback === undefined) delete process.env.AI_ALLOW_LOCAL_FALLBACK;
      else process.env.AI_ALLOW_LOCAL_FALLBACK = previousFallback;
      if (previousDeepSeekKey === undefined) delete process.env.DEEPSEEK_API_KEY;
      else process.env.DEEPSEEK_API_KEY = previousDeepSeekKey;
    }
  });

  it('rebuilds monthly, daily, and hourly layers for a fine-grained combined reading', async () => {
    const previousFallback = process.env.AI_ALLOW_LOCAL_FALLBACK;
    process.env.AI_ALLOW_LOCAL_FALLBACK = '1';
    const previousDeepSeekKey = process.env.DEEPSEEK_API_KEY;
    delete process.env.DEEPSEEK_API_KEY;
    try {
      const response = await postZiweiInterpret(new Request('http://localhost:3000/api/interpret', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Host: 'localhost:3000',
          Origin: 'http://localhost:3000',
        },
        body: JSON.stringify({
          birthInfo: { year: 1987, month: 7, day: 10, hour: 8, gender: 'male' },
          provider: 'deepseek',
          messages: [{ role: 'user', content: '请看 8 月 13 日 9:30 的多层触发' }],
          readingContext: {
            view: 'hecan',
            activeScope: 'liushi',
            selectedDaXianIndex: 3,
            liunianYear: 2026,
            targetMonth: 8,
            targetDay: 13,
            targetHour: 9,
            targetMinute: 30,
          },
        }),
      }));
      const chunks: string[] = [];
      if (!response.body) throw new Error('missing fallback stream');
      await readTextEventStream(response.body, chunk => chunks.push(chunk));

      expect(response.status).toBe(200);
      const text = chunks.join('');
      expect(text).toContain('【流月层】');
      expect(text).toContain('【流日层】');
      expect(text).toContain('【流时层】');
      expect(text).toContain('2026-08-13');
      expect(text).toContain('09:30');
      expect(text).toContain('【多层合参次序】');
    } finally {
      if (previousFallback === undefined) delete process.env.AI_ALLOW_LOCAL_FALLBACK;
      else process.env.AI_ALLOW_LOCAL_FALLBACK = previousFallback;
      if (previousDeepSeekKey === undefined) delete process.env.DEEPSEEK_API_KEY;
      else process.env.DEEPSEEK_API_KEY = previousDeepSeekKey;
    }
  });
});
