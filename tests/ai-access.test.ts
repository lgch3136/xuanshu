import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '../app/api/ai/access/route';
import { AI_ACCESS_COOKIE, hasCodexAccess } from '../lib/ai/request-guard';

const token = 'phone fixture/+';

beforeEach(() => {
  vi.stubEnv('XUANSHU_AI_ACCESS_TOKEN', token);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function access(next?: string, headers: Record<string, string> = {}, supplied = token) {
  const url = new URL('http://localhost:3000/api/ai/access');
  url.searchParams.set('token', supplied);
  if (next !== undefined) url.searchParams.set('next', next);
  return GET(new Request(url, { headers }));
}

function expectPrivate(response: Response) {
  expect(response.headers.get('referrer-policy')).toBe('no-referrer');
  expect(response.headers.get('cache-control')).toContain('no-store');
}

describe('phone AI access', () => {
  it('keeps the phone origin and issues a usable local Codex cookie over LAN HTTP', async () => {
    const next = '/chart?mode=preview#result';
    const response = await access(next, { host: 'phone.test:3000' });
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe(next);
    expectPrivate(response);
    const cookie = response.headers.get('set-cookie')!;
    expect(cookie).toContain(AI_ACCESS_COOKIE + '=');
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(cookie).toMatch(/Max-Age=2592000/i);
    expect(cookie).not.toMatch(/Secure|Domain=/i);
    expect(hasCodexAccess(new Request('http://phone.test:3000/', {
      headers: { cookie: cookie.split(';')[0] },
    }))).toBe(true);
  });

  it('uses Secure behind HTTPS without putting proxy host information in Location', async () => {
    const response = await access('/chart?view=summary', {
      'x-forwarded-host': 'phone.test, proxy.test',
      'x-forwarded-proto': 'https, http',
    });
    expect(response.headers.get('set-cookie')).toMatch(/;\s*Secure/i);
    expect(response.headers.get('location')).toBe('/chart?view=summary');
    expectPrivate(response);
  });

  it('keeps direct TLS secure and preserves encoded local query data', async () => {
    const url = new URL('https://phone.test/api/ai/access');
    const next = '/chart?label=%E7%8E%84%E6%9E%A2&tab=one%2Ftwo#summary';
    url.searchParams.set('token', token);
    url.searchParams.set('next', next);
    const response = await GET(new Request(url, { headers: { 'x-forwarded-proto': 'http' } }));
    expect(response.headers.get('set-cookie')).toMatch(/;\s*Secure/i);
    expect(response.headers.get('location')).toBe(next);
  });

  it.each([
    undefined, 'chart', 'https://preview.invalid/', '//preview.invalid',
    '/\\preview.invalid', '/a/..//preview.invalid', '/%2Fpreview.invalid', '/a\nb',
  ])('falls back to the local root for an ambiguous or non-local path: %j', async next => {
    const response = await access(next);
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('/');
  });

  it('never echoes the access parameter in the return query', async () => {
    const response = await access('/chart?token=' + encodeURIComponent(token) + '&view=summary');
    expect(response.headers.get('location')).toBe('/chart?view=summary');
  });

  it.each([[token, ''], [token, 'wrong'], ['', token]])(
    'returns a private rejection without a redirect or cookie (%#)',
    async (configured, supplied) => {
      vi.stubEnv('XUANSHU_AI_ACCESS_TOKEN', configured);
      const response = await access('/chart', {}, supplied);
      expect(response.status).toBe(403);
      expectPrivate(response);
      expect(response.headers.has('location')).toBe(false);
      expect(response.headers.has('set-cookie')).toBe(false);
      expect(await response.text()).not.toContain(token);
    },
  );
});
