import { useMemo, useState } from 'react';
import Link from 'next/link';
import { copyText } from '@/lib/shared/copy-text';
import type { BaziChart, BaziInsight } from '@/lib/bazi/types';
import {
  getAllBaziClassicEntries,
  getAllBaziClassicPassages,
  getBaziClassicEntries,
  searchBaziClassicPassages,
} from '@/lib/bazi/classics';
import { buildBaziInsightAiPrompt, getBaziInsightClassicQuery } from '@/lib/bazi/prompts';
import { buildBaziReviewNote } from '@/lib/bazi/review-note';

export default function BaziStudy({ chart, activeInsight, onSelect, onAsk, disabled }: {
  chart: BaziChart; activeInsight: BaziInsight['id']; onSelect: (id: BaziInsight['id']) => void;
  onAsk: (prompt: string) => void; disabled: boolean;
}) {
  const selectedInsight = chart.insights.find(item => item.id === activeInsight) ?? chart.insights[0];
  const [classicQuery, setClassicQuery] = useState('');
  const [review, setReview] = useState<{ key: string; text: string; copied: boolean }>();
  const reviewKey = [activeInsight, chart.luck.currentYear, chart.luck.currentMonth, chart.luck.currentDay,
    chart.luck.currentHour, chart.luck.currentMinute].join(':');
  const reviewText = review?.key === reviewKey ? review.text : '';
  const reviewCopied = Boolean(reviewText && review?.copied);
  const handleCopyReviewNote = async () => {
    const note = buildBaziReviewNote(chart, selectedInsight);
    setReview({ key: reviewKey, text: note, copied: await copyText(note) });
  };
  const query = classicQuery.trim() || getBaziInsightClassicQuery(selectedInsight);
  const classicEntries = useMemo(() => getBaziClassicEntries(selectedInsight.summary, chart).slice(0, 4), [chart, selectedInsight]);
  const classicPassages = useMemo(() => searchBaziClassicPassages(query, chart, 4), [chart, query]);

  return (
    <section className="bazi-study" aria-label="研读与复盘">
      <div className="bazi-insight-grid" role="group" aria-label="研读主题">
        {chart.insights.map(insight =>
          <button key={insight.id} type="button" aria-pressed={activeInsight === insight.id}
            onClick={() => { onSelect(insight.id); setClassicQuery(''); }}>{insight.title}</button>)}
      </div>
      <div className="bazi-reading-strip">
        <p>{selectedInsight.summary}</p>
        <div className="bazi-reading-actions">
          <button type="button" disabled={disabled}
            onClick={() => onAsk(buildBaziInsightAiPrompt(selectedInsight, chart.luck.currentYear))}>带入解读</button>
          <button type="button" onClick={handleCopyReviewNote}>
            {reviewCopied ? '已复制摘要' : '复制复盘摘要'}
          </button>
        </div>
        {reviewText && !reviewCopied && <label className="bazi-review-note">
          <span role="status">浏览器未允许复制，请手动复制。</span>
          <textarea readOnly rows={7} value={reviewText} aria-label="八字复盘摘要内容" onFocus={event => event.currentTarget.select()} />
        </label>}
      </div>
      <details className="bazi-methodology">
        <summary>排盘口径与未计算项</summary>
        <div>
          <p><strong>历法边界</strong>{chart.methodology.pillarBoundary}</p>
          <p><strong>子时规则</strong>{chart.methodology.dayBoundary}</p>
          <p><strong>时间校正</strong>{chart.methodology.timeBasis}</p>
          <p><strong>起运方法</strong>{chart.methodology.luckStart}</p>
          <p><strong>未自动判定</strong>{chart.methodology.notCalculated.join('、')}</p>
        </div>
      </details>
      <div className="bazi-classics">
        <h2>古籍依据</h2>
        <p>{getAllBaziClassicEntries().length} 组子平原则 · {getAllBaziClassicPassages().length} 段原文与摘要</p>
        <label className="bazi-classic-search">
          <span>检索依据</span>
          <input
            type="search"
            value={classicQuery}
            onChange={event => setClassicQuery(event.target.value)}
            placeholder="如：月令、财官、五行、流年"
          />
        </label>
        <div className="bazi-classic-passages">
          {!classicPassages.length && <p role="status">未找到相关篇目，换个关键词试试。</p>}
            {classicPassages.map(passage => (
              <article key={passage.id}>
                <span className="bazi-classic-meta">《{passage.source}》{passage.section}<i>{passage.textType}</i></span>
                <strong>{passage.title}</strong>
                {passage.textType === '原文短摘'
                  ? <blockquote>{passage.excerpt}</blockquote>
                  : <div className="bazi-classic-summary">{passage.excerpt}</div>}
                <p>{passage.note}</p>
                <em>盘面用法：{passage.chartUse}</em>
                <em>边界：{passage.boundary}</em>
                <a href={passage.sourceUrl} target="_blank" rel="noreferrer">核对篇目 ↗</a>
              </article>
            ))}
          </div>
        {!classicQuery.trim() && <details>
          <summary>本题相关的子平原则</summary>
          {classicEntries.map(entry => (
            <article key={entry.source}>
              <span className="bazi-classic-meta">《{entry.source}》<i>{entry.textType}</i></span>
              <p>{entry.topic}：{entry.principle}</p>
              <em>用法：{entry.usage}</em>
              <em>边界：{entry.boundary}</em>
              <a href={entry.sourceUrl} target="_blank" rel="noreferrer">核对书目 ↗</a>
            </article>
          ))}
        </details>}
        <Link href="/library#bazi-classics">查看八字书目</Link>
      </div>
    </section>
  );
}
