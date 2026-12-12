// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import ReferenceLibrary from '@/app/references/ReferenceLibrary';
import { POST } from '@/app/api/references/bazi-search/route';

const sample = {
  year: '1993', month: '6', day: '16', clockHour: '10', clockMinute: '30', gender: 'male' as const,
  unknownTime: false, longitude: 120, name: '样本代号', province: '', city: '',
};
const click = async (text: string) => act(async () => {
  const item = Array.from(document.querySelectorAll('button')).find(el => el.textContent === text);
  if (!item) throw Error('Missing button: ' + text);
  item.click();
});

afterEach(() => vi.unstubAllGlobals());

it('ignores stale matches, preserves tab state, then invalidates the results when the birth date changes', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const requests: { body: string; signal?: AbortSignal | null; reply: (response: Response) => void }[] = [];
  vi.stubGlobal('fetch', (_path: string, options: RequestInit) =>
    new Promise<Response>(reply => requests.push({ body: String(options.body), signal: options.signal, reply })));
  const root = createRoot(document.body.appendChild(document.createElement('div')));
  const finish = async (i: number) => act(async () => {
    requests[i].reply(await POST(new Request('http://localhost/api/references/bazi-search', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: requests[i].body,
    })));
  });
  try {
    await act(async () => root.render(<ReferenceLibrary initialForm={sample} initialMode="day-master" />));
    expect(requests).toHaveLength(1);
    expect(requests[0].body).not.toContain('样本代号');
    await click('综合结构');
    expect(requests[0].signal?.aborted).toBe(true);
    await finish(1);
    const result = document.querySelector('.reference-search-report')!;
    const snapshot = result.textContent;
    expect(result.querySelector('[data-columns="4"] [role="row"]')?.childElementCount).toBe(5);
    await finish(0);
    expect(document.querySelector('.reference-search-report')?.textContent).toBe(snapshot);
    await click('按姓名浏览');
    await click('按生辰查找');
    expect(document.querySelector('.reference-search-report')).toBe(result);
    const day = document.querySelector<HTMLSelectElement>('[aria-label="出生日期"]')!;
    await act(async () => {
      day.value = '20';
      day.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(document.querySelector('.reference-search-report')).toBeNull();
    await click('同日柱');
    expect(requests).toHaveLength(2);
    await click('查找可对照命例');
    expect(JSON.parse(requests[2].body)).toMatchObject({ day: 20, mode: 'day-pillar' });
    await act(async () => requests[2].reply(new Response('temporary error', { status: 502 })));
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('请检查网络');
  } finally {
    await act(async () => root.unmount());
  }
});
