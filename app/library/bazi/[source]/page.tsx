import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import {
  getAllBaziClassicEntries,
  getAllBaziClassicPassages,
  getAllBaziClassicSources,
  getBaziClassicSource,
} from '@/lib/bazi/classics';

interface BaziSourcePageProps {
  params: Promise<{ source: string }>;
}

export function generateStaticParams() {
  return getAllBaziClassicSources().map(source => ({ source: source.source }));
}

export async function generateMetadata({ params }: BaziSourcePageProps): Promise<Metadata> {
  const { source: sourceParam } = await params;
  const source = getBaziClassicSource(decodeURIComponent(sourceParam));
  if (!source) return { title: '八字古籍资料卡' };
  return {
    title: `《${source.source}》 · 子平八字古籍资料卡`,
    description: `${source.canonicalTitle}的版本状态、原文短摘、编校摘要、盘面用途与使用边界。`,
  };
}

export default async function BaziSourcePage({ params }: BaziSourcePageProps) {
  const { source: sourceParam } = await params;
  const sourceName = decodeURIComponent(sourceParam);
  const source = getBaziClassicSource(sourceName);
  if (!source) notFound();

  const entry = getAllBaziClassicEntries().find(item => item.source === source.source);
  const passages = getAllBaziClassicPassages().filter(item => item.source === source.source);

  return (
    <main className="mystic-page bazi-source-page">
      <header className="legal-header">
        <Link href="/library#bazi-classics">‹ 八字古籍</Link>
        <span>子平资料卡</span>
        <Link href="/chart?view=bazi">排八字</Link>
      </header>

      <div className="bazi-source-inner">
        <section className="bazi-source-hero">
          <span>ZIPING CLASSICS · {passages.length} 张资料卡</span>
          <h1>《{source.source}》</h1>
          <p>{source.attributedAuthor}</p>
          <strong>{entry?.topic ?? '文献源流'}</strong>
          <p>{entry?.principle ?? source.note}</p>
        </section>

        <section className="bazi-source-ledger" aria-label="版本与收录状态">
          <div><span>底本入口</span><strong>{source.edition}</strong></div>
          <div><span>来源类型</span><strong>{source.sourceType}</strong></div>
          <div><span>本地收录</span><strong>{source.localStatus}</strong></div>
          <div><span>校勘状态</span><strong>{source.reliability}</strong></div>
        </section>

        <section className="bazi-source-note">
          <h2>使用说明</h2>
          <p>{source.note}</p>
          {entry && <p><strong>盘面用途：</strong>{entry.usage}</p>}
          {entry && <p><strong>使用边界：</strong>{entry.boundary}</p>}
        </section>

        <section className="bazi-source-passages" aria-labelledby="passages-heading">
          <div className="bazi-source-section-head">
            <div>
              <span>已编目条目</span>
              <h2 id="passages-heading">原文短摘与编校摘要</h2>
            </div>
            <a href={source.sourceUrl} target="_blank" rel="noreferrer">核对外部底本 ↗</a>
          </div>

          {passages.length > 0 ? (
            <div className="bazi-source-passage-list">
              {passages.map(passage => (
                <article key={passage.id} id={passage.id}>
                  <header>
                    <div>
                      <span>{passage.section}</span>
                      <h3>{passage.title}</h3>
                    </div>
                    <em data-kind={passage.textType}>{passage.textType}</em>
                  </header>
                  <blockquote>{passage.textType === '原文短摘' ? `“${passage.excerpt}”` : passage.excerpt}</blockquote>
                  <dl>
                    <div><dt>编校说明</dt><dd>{passage.note}</dd></div>
                    <div><dt>盘面用途</dt><dd>{passage.chartUse}</dd></div>
                    <div><dt>使用边界</dt><dd>{passage.boundary}</dd></div>
                  </dl>
                  <a href={passage.sourceUrl} target="_blank" rel="noreferrer">前往对应篇目核对 ↗</a>
                </article>
              ))}
            </div>
          ) : (
            <div className="bazi-source-empty">该书目已登记来源，具体篇目仍在编校中。</div>
          )}
        </section>
      </div>
    </main>
  );
}
