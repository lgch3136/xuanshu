'use client';
import { useState } from 'react';
import type { ZiweiChart } from '@/lib/ziwei/types';
import { detectPatterns } from '@/lib/ziwei/patterns';

const LevelStyle = {
  excellent: { dot: 'bg-cyan-400', label: 'text-cyan-500', badge: 'text-cyan-500 bg-cyan-500/10 border-cyan-500/25' },
  good:      { dot: 'bg-sky-400',   label: 'text-sky-500',   badge: 'text-sky-500 bg-sky-500/10 border-sky-500/25' },
  neutral:   { dot: 'bg-slate-400', label: 'text-slate-400', badge: 'text-slate-400 bg-slate-500/10 border-slate-500/20' },
  caution:   { dot: 'bg-rose-500', label: 'text-rose-500', badge: 'text-rose-500 bg-rose-500/10 border-rose-500/25' },
};

export default function PatternsCard({ chart }: { chart: ZiweiChart }) {
  const patterns = chart.birthInfo.unknownTime ? [] : detectPatterns(chart);
  const [expanded, setExpanded] = useState(false);
  if (patterns.length === 0) return null;

  return (
    <div className="chart-pattern-card card-glass rounded-xl mb-4">
      <button
        type="button"
        className="chart-pattern-toggle"
        aria-expanded={expanded}
        onClick={() => setExpanded(value => !value)}
      >
        <span aria-hidden="true" style={{ color: 'var(--t-gold)', opacity: 0.6 }}>◉</span>
        <span>
          <strong>组合与格局索引</strong>
          <small>{patterns.slice(0, 2).map(pattern => pattern.name).join(' · ')}</small>
        </span>
        <em>{patterns.length}条</em>
        <i aria-hidden="true">⌄</i>
      </button>
      {expanded && <div className="chart-pattern-list space-y-2">
        {patterns.map((p, i) => {
          const st = LevelStyle[p.level];
          return (
            <div
              key={`${p.name}-${i}`}
              className="card-inner rounded-lg p-3"
            >
              <div className="flex items-center gap-2 mb-1.5">
                <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${st.dot}`} />
                <span className={`text-[11px] font-medium ${st.label}`}>{p.name}</span>
                <div className="flex gap-1 ml-auto">
                  {p.palaces.slice(0, 2).map(pa => (
                    <span key={pa} className={`text-[8px] px-1.5 py-px rounded-full border ${st.badge}`}>
                      {pa.replace('宫', '')}
                    </span>
                  ))}
                </div>
              </div>

              <p className="text-[10px] leading-relaxed pl-3.5" style={{ color: 'var(--t-text2)' }}>
                {p.description}
              </p>

              {p.conditions && (
                <div className="mt-2 pl-3.5 space-y-0.5">
                  {p.conditions.required.length > 0 && (
                    <div className="text-[9px] leading-relaxed" style={{ color: 'var(--t-text2)', opacity: 0.85 }}>
                      <span className="font-medium" style={{ color: 'var(--t-gold)' }}>已满足</span>
                      <span style={{ opacity: 0.6 }}> · </span>
                      {p.conditions.required.join('、')}
                    </div>
                  )}
                  {p.conditions.bonus && p.conditions.bonus.length > 0 && (
                    <div className="text-[9px] leading-relaxed" style={{ color: 'var(--t-text2)', opacity: 0.85 }}>
                      <span className="font-medium text-emerald-500">增强线索</span>
                      <span style={{ opacity: 0.6 }}> · </span>
                      {p.conditions.bonus.join('、')}
                    </div>
                  )}
                  {p.conditions.breaking && p.conditions.breaking.length > 0 && (
                    <div className="text-[9px] leading-relaxed" style={{ color: 'var(--t-text2)', opacity: 0.85 }}>
                      <span className="font-medium text-rose-500">减力线索</span>
                      <span style={{ opacity: 0.6 }}> · </span>
                      {p.conditions.breaking.join('、')}
                    </div>
                  )}
                </div>
              )}

              {p.boundary && <p className="text-[9px] mt-2 pl-3.5 leading-relaxed" style={{ color: 'var(--t-faint)' }}>{p.boundary}</p>}
              {p.source && (
                <div className="text-[9px] mt-1.5 pl-3.5" style={{ color: 'var(--t-faint)' }}>
                  {p.sourceStatus} · {p.source}
                  {p.sourceUrl && <a href={p.sourceUrl} target="_blank" rel="noreferrer" className="ml-1" style={{ color: 'var(--t-accent)' }}>核对 ↗</a>}
                </div>
              )}
            </div>
          );
        })}
      </div>}
    </div>
  );
}
