/**
 * /library/search?q=xxx — 搜索结果页
 */

import Link from 'next/link';
import { searchClassics, getParagraphById } from '@/lib/classics';
import { getBaziClassicSource, searchBaziClassicLibrary } from '@/lib/bazi/classics';
import LibrarySearch from '../LibrarySearch';

export const metadata = {
  title: '搜索 · 古籍资料库',
};

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const sp = await searchParams;
  const query = Array.isArray(sp.q) ? sp.q[0] : sp.q;
  const q = query?.trim().slice(0, 80) || '';
  const ziweiHits = q ? searchClassics(q, 50) : [];
  const baziHits = q ? searchBaziClassicLibrary(q, 50) : [];
  const totalHits = ziweiHits.length + baziHits.length;

  return (
    <main className="mystic-page" style={{ minHeight: '100vh' }}>
      <div className="px-6 py-4 flex items-center justify-between"
        style={{ borderBottom: '1px solid rgba(47,113,136,0.18)', background: 'color-mix(in srgb, var(--bg-page) 86%, transparent)', backdropFilter: 'blur(18px)' }}>
        <Link href="/library" style={{ fontSize: '12px', color: 'var(--ac)', letterSpacing: '0.3em', textDecoration: 'none' }}>
          ← 古籍库
        </Link>
        <div style={{ fontSize: '12px', color: 'var(--tx-3)', letterSpacing: '0.2em' }}>
          搜索结果
        </div>
        <Link href="/" style={{ fontSize: '12px', color: 'var(--ac)', letterSpacing: '0.2em', textDecoration: 'none' }}>
          首页 →
        </Link>
      </div>

      <div className="max-w-3xl mx-auto px-6 py-12">
        <div className="text-center mb-10">
          <div style={{ fontSize: '13px', color: 'var(--tx-3)', letterSpacing: '0.15em', marginBottom: '4px' }}>
            搜索关键词
          </div>
          <h1 className="library-search-title" style={{ fontSize: 'clamp(22px, 3.5vw, 32px)', fontWeight: 700, color: 'var(--tx-0)', letterSpacing: '0.1em' }}>
            {q ? `「${q}」` : '等待关键词'}
          </h1>
          <div style={{ fontSize: '12px', color: 'var(--tx-3)', marginTop: '8px' }}>
            共找到 <strong style={{ color: 'var(--ac)' }}>{totalHits}</strong> 条资料匹配
            {totalHits > 0 ? ` · 紫微 ${ziweiHits.length} / 八字 ${baziHits.length}` : ''}
          </div>
        </div>

        <div className="library-search-again">
          <LibrarySearch initialQuery={q} />
        </div>

        {totalHits === 0 ? (
          <div style={{
            background: 'var(--bg-card)',
            padding: '40px 20px',
            borderRadius: '8px',
            textAlign: 'center',
            color: 'var(--tx-2)',
            border: '1px solid rgba(47,113,136,0.15)',
          }}>
            <div style={{ fontSize: '40px', marginBottom: '12px', opacity: 0.4 }}>玄</div>
            {q ? (
              <>
                <div style={{ fontSize: '14px', marginBottom: '6px' }}>暂未在已收录古籍中找到这个关键词</div>
                <div style={{ fontSize: '11px', color: 'var(--tx-3)', lineHeight: 1.7 }}>
                  我们持续补充内容中。可尝试搜索：<br />
                  <span style={{ color: 'var(--ac)' }}>七杀朝斗 / 化忌 / 月令 / 十神 / 调候 / 大运流年</span>
                </div>
              </>
            ) : (
              <div style={{ fontSize: '13px' }}>请输入要搜索的关键词</div>
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
            {ziweiHits.length > 0 && (
              <section aria-labelledby="ziwei-search-heading">
                <div id="ziwei-search-heading" style={{ marginBottom: '10px', color: 'var(--tx-3)', fontSize: '11px', letterSpacing: '0.16em' }}>紫微斗数 · {ziweiHits.length} 条</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {ziweiHits.map((hit, i) => {
                    const ctx = getParagraphById(hit.paragraphId);
                    const chapterIdx = ctx?.chapterIdx ?? 0;
                    return (
                      <Link
                        key={`${hit.paragraphId}-${i}`}
                        href={`/library/${hit.bookSlug}/${chapterIdx}#${hit.paragraphId}`}
                        style={{
                          display: 'block',
                          background: 'var(--bg-card)',
                          padding: '16px 20px',
                          borderRadius: '8px',
                          border: '1px solid rgba(47,113,136,0.18)',
                          textDecoration: 'none',
                          color: 'inherit',
                          transition: 'border-color 0.15s',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11px', color: 'var(--tx-3)', marginBottom: '8px', letterSpacing: '0.1em' }}>
                          <span style={{ color: 'var(--ac)', fontWeight: 600 }}>《{hit.bookTitle}》</span>
                          <span style={{ opacity: 0.5 }}>·</span>
                          <span>{hit.chapterTitle}</span>
                          <span style={{ padding: '2px 5px', borderRadius: '4px', background: 'rgba(47,113,136,0.08)', color: 'var(--ac)', fontSize: '9px' }}>{hit.textType}</span>
                        </div>
                        <div style={{ fontSize: '14px', color: 'var(--tx-0)', lineHeight: 1.9, letterSpacing: '0.02em' }} dangerouslySetInnerHTML={{ __html: hit.snippet }} />
                        {hit.boundary && <div style={{ marginTop: '7px', color: 'var(--tx-3)', fontSize: '10px', lineHeight: 1.6 }}>{hit.boundary}</div>}
                      </Link>
                    );
                  })}
                </div>
              </section>
            )}

            {baziHits.length > 0 && (
              <section aria-labelledby="bazi-search-heading">
                <div id="bazi-search-heading" style={{ marginBottom: '10px', color: 'var(--tx-3)', fontSize: '11px', letterSpacing: '0.16em' }}>子平八字 · {baziHits.length} 条</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {baziHits.map((hit) => {
                    const source = getBaziClassicSource(hit.source);
                    return (
                      <Link
                        key={hit.id}
                        href={`/library/bazi/${encodeURIComponent(hit.source)}#${hit.id}`}
                        style={{
                          display: 'block',
                          background: 'var(--bg-card)',
                          padding: '16px 20px',
                          borderRadius: '8px',
                          border: '1px solid rgba(47,113,136,0.18)',
                          textDecoration: 'none',
                          color: 'inherit',
                        }}
                      >
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', fontSize: '11px', color: 'var(--tx-3)', marginBottom: '8px' }}>
                          <span style={{ color: 'var(--ac)', fontWeight: 600 }}>《{hit.source}》</span>
                          <span>{hit.section}</span>
                          <span style={{ marginLeft: 'auto', padding: '2px 6px', border: '1px solid rgba(47,113,136,0.22)', borderRadius: '4px', color: 'var(--ac)', fontSize: '10px' }}>{hit.textType}</span>
                        </div>
                        <strong style={{ display: 'block', color: 'var(--tx-0)', fontSize: '14px', fontWeight: 600 }}>{hit.title}</strong>
                        <p style={{ margin: '7px 0 0', color: 'var(--tx-1)', fontSize: '13px', lineHeight: 1.8 }}>{hit.textType === '原文短摘' ? `“${hit.excerpt}”` : hit.excerpt}</p>
                        <p style={{ margin: '7px 0 0', color: 'var(--tx-3)', fontSize: '11px', lineHeight: 1.7 }}>{source?.reliability ?? '来源状态待补'} · {hit.boundary}</p>
                      </Link>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      <style>{`
        mark { background: rgba(130,200,220,0.24); color: var(--ac-dim); padding: 0 2px; border-radius: 2px; font-weight: 600; }
      `}</style>
    </main>
  );
}
