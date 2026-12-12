/**
 * 古籍原典查询库 · 主页
 *
 * 列出所有收录古籍 + 全局搜索入口
 */

import Link from 'next/link';
import { ALL_BOOKS, TOTAL_PARAGRAPHS } from '@/lib/classics';
import {
  getAllBaziClassicEntries,
  getAllBaziClassicPassages,
  getAllBaziClassicSources,
} from '@/lib/bazi/classics';
import LibrarySearch from './LibrarySearch';
import WorkspaceHeader from '@/components/WorkspaceHeader';

export const metadata = {
  title: '命理古籍资料库 · 紫微斗数与子平八字',
  description: '紫微斗数与子平八字古籍资料检索，包含本地段落、原文短摘、编校摘要和可复核底本入口。',
};

export default function LibraryHomePage() {
  const baziSources = getAllBaziClassicSources();
  const baziEntries = getAllBaziClassicEntries();
  const baziPassages = getAllBaziClassicPassages();

  return (
    <main className="mystic-page" style={{ minHeight: '100vh' }}>
      <WorkspaceHeader />
      <div className="workspace-page-heading">
        <h1>命理古籍资料库</h1>
        <p>
          紫微 <strong style={{ color: 'var(--ac)' }}>{ALL_BOOKS.length}</strong> 部 / {TOTAL_PARAGRAPHS} 段 · 子平 <strong style={{ color: 'var(--ac)' }}>{baziSources.length}</strong> 部 / {baziPassages.length} 张资料卡
        </p>
      </div>

      {/* 搜索 */}
      <div className="max-w-5xl mx-auto px-6 mb-8">
        <LibrarySearch />
      </div>

      {/* 古籍列表 */}
      <div className="max-w-5xl mx-auto px-6 pb-20">
        <section aria-labelledby="ziwei-classics-heading">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', gap: '20px', marginBottom: '18px' }}>
            <div>
              <div style={{ fontSize: '11px', color: 'var(--ac)', letterSpacing: '0.18em', marginBottom: '6px' }}>ZIWEI · 紫微斗数</div>
              <h2 id="ziwei-classics-heading" style={{ margin: 0, color: 'var(--tx-0)', fontSize: '22px', letterSpacing: '0.08em' }}>资料卡与校录短摘</h2>
            </div>
            <span style={{ color: 'var(--tx-3)', fontSize: '12px' }}>{TOTAL_PARAGRAPHS} 段可检索</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {ALL_BOOKS.map(book => (
              <Link
                key={book.slug}
                href={`/library/${book.slug}`}
                style={{
                  display: 'block',
                  background: 'var(--bg-card)',
                  border: '1px solid rgba(47,113,136,0.18)',
                  borderRadius: '8px',
                  padding: '24px',
                  textDecoration: 'none',
                  transition: 'all 0.2s',
                  boxShadow: '0 18px 48px rgba(16,48,60,0.08)',
                }}
                className="hover:shadow-lg"
              >
                <div style={{ fontSize: '11px', color: 'var(--tx-3)', letterSpacing: '0.2em', marginBottom: '6px' }}>
                  {book.dynasty} · {book.author.split(' ')[0]}
                </div>
                <div style={{ fontSize: '20px', fontWeight: 600, color: 'var(--tx-0)', marginBottom: '10px', letterSpacing: '0.1em' }}>
                  《{book.title}》
                </div>
                <div style={{ fontSize: '14px', color: 'var(--tx-2)', lineHeight: 1.7, marginBottom: '14px' }}>
                  {book.intro}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '12px' }}>
                  {[book.contentStatus, book.edition, book.reliability].map(label => (
                    <span key={label} style={{ padding: '4px 7px', borderRadius: '4px', background: 'rgba(47,113,136,0.07)', color: 'var(--tx-3)', fontSize: '11px' }}>{label}</span>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: '12px', fontSize: '11px', color: 'var(--tx-3)' }}>
                  <span>{book.chapters.length} 章节</span>
                  <span style={{ color: 'rgba(47,113,136,0.44)' }}>·</span>
                  <span>{book.chapters.reduce((s, c) => s + c.paragraphs.length, 0)} 条资料</span>
                </div>
                <div style={{ display: 'inline-flex', marginTop: '14px', fontSize: '11px', color: 'var(--ac)', letterSpacing: '0.15em', fontWeight: 500 }}>
                  进入查阅 →
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section id="bazi-classics" aria-labelledby="bazi-classics-heading" style={{ marginTop: '56px', scrollMarginTop: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', gap: '20px', marginBottom: '18px' }}>
            <div>
              <div style={{ fontSize: '11px', color: 'var(--ac)', letterSpacing: '0.18em', marginBottom: '6px' }}>ZIPING · 子平八字</div>
              <h2 id="bazi-classics-heading" style={{ margin: 0, color: 'var(--tx-0)', fontSize: '22px', letterSpacing: '0.08em' }}>书目与篇目台账</h2>
            </div>
            <span style={{ color: 'var(--tx-3)', fontSize: '12px' }}>{baziPassages.length} 张资料卡</span>
          </div>
          <p style={{ maxWidth: '720px', margin: '0 0 20px', color: 'var(--tx-2)', fontSize: '13px', lineHeight: 1.8 }}>
            “原文短摘”可沿篇目入口核对；“编校摘要”只整理阅读方法，不冒充古籍原句。版本尚未稳定的书目会保留校勘提示。
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {baziSources.map((source) => {
              const entry = baziEntries.find(item => item.source === source.source);
              const passageCount = baziPassages.filter(item => item.source === source.source).length;
              return (
                <article
                  key={source.source}
                  style={{
                    minWidth: 0,
                    padding: '20px',
                    border: '1px solid rgba(47,113,136,0.18)',
                    borderRadius: '8px',
                    background: 'var(--bg-card)',
                    boxShadow: '0 14px 36px rgba(16,48,60,0.06)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '14px', alignItems: 'start' }}>
                    <div style={{ minWidth: 0 }}>
                      <h3 style={{ margin: 0, color: 'var(--tx-0)', fontSize: '18px', letterSpacing: '0.06em' }}>《{source.source}》</h3>
                      <p style={{ margin: '6px 0 0', color: 'var(--tx-3)', fontSize: '11px', lineHeight: 1.6 }}>{source.attributedAuthor}</p>
                    </div>
                    <span style={{ flex: '0 0 auto', padding: '4px 7px', border: '1px solid rgba(47,113,136,0.22)', borderRadius: '4px', color: 'var(--ac)', fontSize: '11px' }}>{passageCount} 卡</span>
                  </div>
                  <p style={{ margin: '14px 0 0', color: 'var(--tx-1)', fontSize: '13px', lineHeight: 1.7 }}>{entry?.topic ?? '源流资料'}：{entry?.principle ?? source.note}</p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '14px' }}>
                    {[source.sourceType, source.accessStatus, source.reliability].map(label => (
                      <span key={label} style={{ padding: '4px 7px', borderRadius: '4px', background: 'rgba(47,113,136,0.07)', color: 'var(--tx-3)', fontSize: '11px' }}>{label}</span>
                    ))}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', marginTop: '15px' }}>
                    <Link href={`/library/bazi/${encodeURIComponent(source.source)}`} style={{ display: 'inline-flex', alignItems: 'center', minHeight: '44px', color: 'var(--ac)', fontSize: '12px', textDecoration: 'none' }}>
                      在玄枢阅读资料卡 →
                    </Link>
                    <a href={source.sourceUrl} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', minHeight: '44px', color: 'var(--tx-3)', fontSize: '12px', textDecoration: 'none' }}>
                      核对底本 ↗
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* 底部说明 */}
        <div style={{ marginTop: '60px', padding: '24px', background: 'rgba(47,113,136,0.06)', border: '1px solid rgba(47,113,136,0.12)', borderRadius: '8px', textAlign: 'center' }}>
          <div style={{ fontSize: '11px', color: 'var(--ac-dim)', fontWeight: 600, letterSpacing: '0.15em', marginBottom: '8px' }}>
            关于本库
          </div>
          <div style={{ fontSize: '12px', color: 'var(--tx-2)', lineHeight: 1.8, maxWidth: '600px', margin: '0 auto' }}>
            本库展示当前已整理的本地段落、原文短摘和编校摘要，并不等同完整校勘本。<br />
            阅读具体论断时，请同时查看书名、篇目、版本状态与使用边界；严肃研究仍应回到底本逐条核对。
          </div>
        </div>
      </div>
    </main>
  );
}
