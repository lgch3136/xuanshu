import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as billing from '@/lib/billing';

// The test runner preserves JSX; compile these server pages without changing its shared config.
function loadPage(path: string, catalog = billing.DEFAULT_PRODUCT_CATALOG): () => React.ReactElement {
  const filename = new URL(path, import.meta.url);
  const compiled = ts.transpileModule(readFileSync(filename, 'utf8'), {
    fileName: filename.pathname,
    compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  });
  const exports: { default?: () => React.ReactElement } = {};
  const imports: Record<string, unknown> = {
    'next/link': ({ children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => React.createElement('a', props, children),
    'next/navigation': { notFound: () => { throw new Error('preview-not-found'); } },
    '@/lib/billing': { ...billing, DEFAULT_PRODUCT_CATALOG: catalog },
  };
  runInNewContext(compiled.outputText, {
    exports, React, process,
    require: (name: string) => {
      if (!(name in imports)) throw new Error(`Unexpected page import: ${name}`);
      return imports[name];
    },
  }, { filename: filename.pathname });
  return exports.default!;
}

const AccountPreviewPage = loadPage('../app/account/page.tsx');
const MembershipPreviewPage = loadPage('../app/membership/page.tsx');
const BillingAdminPreviewPage = loadPage('../app/admin/billing/page.tsx');

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('XUANSHU_COMMERCE_PREVIEW', '');
  vi.stubEnv('XUANSHU_ADMIN_PREVIEW', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('commerce preview navigation', () => {
  it('keeps all commerce pages closed in production by default', () => {
    for (const page of [AccountPreviewPage, MembershipPreviewPage, BillingAdminPreviewPage]) {
      expect(page).toThrow('preview-not-found');
    }
  });

  it('does not link a commerce-only preview to the disabled admin page', () => {
    vi.stubEnv('XUANSHU_COMMERCE_PREVIEW', '1');
    const html = renderToStaticMarkup(MembershipPreviewPage());

    expect(html).toContain('href="/account"');
    expect(html).not.toContain('href="/admin/billing"');
    expect(html).toContain('当前不接受付款');
    expect(html).toContain('尚未开放');
    expect(renderToStaticMarkup(AccountPreviewPage())).not.toContain('可导出·可删除');
    expect(BillingAdminPreviewPage).toThrow('preview-not-found');
  });

  it('keeps draft prices internal and renders fixed prices consistently without checkout', () => {
    vi.stubEnv('XUANSHU_COMMERCE_PREVIEW', '1');
    vi.stubEnv('XUANSHU_ADMIN_PREVIEW', '1');
    const product = {
      ...billing.DEFAULT_PRODUCT_CATALOG.products[0],
      price: { kind: 'fixed', money: { amountMinor: 2900, currency: 'CNY' } },
    } as const;
    for (const status of ['draft', 'active', 'retired'] as const) {
      const catalog = { ...billing.DEFAULT_PRODUCT_CATALOG, products: [{ ...product, status }] };
      const member = renderToStaticMarkup(loadPage('../app/membership/page.tsx', catalog)());
      const admin = renderToStaticMarkup(loadPage('../app/admin/billing/page.tsx', catalog)());
      expect(admin).toContain('29.00 CNY');
      expect(admin).not.toContain('全部保持草案与未定价');
      if (status === 'active') expect(member).toContain('29.00 CNY');
      else expect(member).not.toContain('CNY');
      expect(member.includes('1 次解读')).toBe(status !== 'retired');
      expect(member).toContain('当前不接受付款');
      expect(member).not.toMatch(/<button|<form|href="[^"]*checkout/);
    }
  });

  it('gives an admin-only preview a working exit without disabled commerce links', () => {
    vi.stubEnv('XUANSHU_ADMIN_PREVIEW', '1');
    const html = renderToStaticMarkup(BillingAdminPreviewPage());

    expect(html).not.toContain('href="/membership"');
    expect(html).not.toContain('href="/account"');
    expect(html).toContain('href="/"');
    expect(MembershipPreviewPage).toThrow('preview-not-found');
    expect(AccountPreviewPage).toThrow('preview-not-found');
  });

  it.each(['development', 'production'] as const)('retains cross-links when both previews are available in %s', environment => {
    vi.stubEnv('NODE_ENV', environment);
    if (environment === 'production') {
      vi.stubEnv('XUANSHU_COMMERCE_PREVIEW', '1');
      vi.stubEnv('XUANSHU_ADMIN_PREVIEW', '1');
    }

    expect(renderToStaticMarkup(MembershipPreviewPage())).toContain('href="/admin/billing"');
    const admin = renderToStaticMarkup(BillingAdminPreviewPage());
    expect(admin).toContain('href="/membership"');
    expect(admin).toContain('href="/account"');
    expect(renderToStaticMarkup(AccountPreviewPage())).toContain('href="/membership"');
  });
});
