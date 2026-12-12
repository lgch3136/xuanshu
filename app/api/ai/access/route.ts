import { NextResponse } from 'next/server';

import { AI_ACCESS_COOKIE, AI_PRIVATE_HEADERS, aiRequestProtocol, matchesAiAccessToken } from '@/lib/ai/request-guard';

export const runtime = 'nodejs';

function localReturnPath(url: URL): string {
  const next = url.searchParams.get('next');
  if (!next?.startsWith('/') || next.startsWith('//') || /[\\\x00-\x1f\x7f]/.test(next)) return '/';

  // Normalizing dot segments can leave a second leading slash in a relative Location.
  const target = new URL(next, url.origin);
  if (
    target.origin !== url.origin ||
    target.pathname.startsWith('//') ||
    /%(?:2f|5c|[01][0-9a-f]|7f)/i.test(target.pathname)
  ) return '/';
  if (target.searchParams.has('token')) target.searchParams.delete('token');
  return target.pathname + target.search + target.hash;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get('token') ?? '';
  if (!matchesAiAccessToken(token)) {
    return new Response('手机访问地址无效或已过期，请在 Mac 上点“玄枢开关”并重新复制手机地址。', {
      status: 403,
      headers: { ...AI_PRIVATE_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  const response = new NextResponse(null, {
    status: 307,
    headers: { ...AI_PRIVATE_HEADERS, Location: localReturnPath(url) },
  });
  response.cookies.set(AI_ACCESS_COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: aiRequestProtocol(request) !== 'http:',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
  return response;
}
