import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type SearchPage = (props: { searchParams: Promise<{ q?: string | string[] }> }) => Promise<React.ReactElement>;
const searchClassics = vi.fn(() => []);
const searchBaziClassicLibrary = vi.fn(() => []);
const filename = new URL('../app/library/search/page.tsx', import.meta.url);
// Match the server-page test setup without changing the shared JSX configuration.
const compiled = ts.transpileModule(readFileSync(filename, 'utf8'), {
  fileName: filename.pathname,
  compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
});
const pageModule: { default?: SearchPage } = {};
const imports: Record<string, unknown> = {
  'next/link': ({ children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => React.createElement('a', props, children),
  '@/lib/classics': { searchClassics },
  '@/lib/bazi/classics': { searchBaziClassicLibrary },
  '../LibrarySearch': ({ initialQuery }: { initialQuery: string }) => React.createElement('input', { defaultValue: initialQuery }),
};
runInNewContext(compiled.outputText, {
  exports: pageModule, React,
  require: (name: string) => {
    if (!(name in imports)) throw new Error(`Unexpected search-page import: ${name}`);
    return imports[name];
  },
}, { filename: filename.pathname });

beforeEach(() => vi.clearAllMocks());

describe('library search query boundary', () => {
  it.each<[string | string[] | undefined, string]>([
    ['  化忌  ', '化忌'],
    [['  化忌  ', '十神'], '化忌'],
    [['   ', '十神'], ''],
    [[], ''],
    [undefined, ''],
    ['   ', ''],
    [['字'.repeat(90), '十神'], '字'.repeat(80)],
  ])('normalizes %j before rendering and searching', async (q, expected) => {
    const html = renderToStaticMarkup(await pageModule.default!({ searchParams: Promise.resolve({ q }) }));

    expect(html).toContain(`value="${expected}"`);
    expect(html).toContain(expected ? `「${expected}」` : '等待关键词');
    for (const search of [searchClassics, searchBaziClassicLibrary]) {
      if (expected) expect(search).toHaveBeenCalledExactlyOnceWith(expected, 50);
      else expect(search).not.toHaveBeenCalled();
    }
  });
});
