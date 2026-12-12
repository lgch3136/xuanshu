'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import ReferenceSourceCard from '@/components/ReferenceSourceCard';
import { PUBLISHED_REFERENCES, type FamousReference } from '@/lib/references';
import type { BirthFormState } from '@/components/BirthForm';
import type { BaziSimilarityMode } from '@/lib/references/bazi-similarity';
import BaziReferenceSearch from './BaziReferenceSearch';

type Filter = 'all' | 'exact' | 'rounded' | 'unknown';

function matchesFilter(reference: FamousReference, filter: Filter) {
  if (filter === 'exact') return reference.birth.precision === 'minute';
  if (filter === 'rounded') return ['rounded', 'range', 'shichen', 'hour'].includes(reference.birth.precision);
  if (filter === 'unknown') return reference.birth.precision === 'unknown';
  return true;
}

interface ReferenceLibraryProps {
  initialReference?: FamousReference;
  initialForm?: BirthFormState | null;
  initialMode?: BaziSimilarityMode;
  initialView?: 'finder' | 'browse';
  initialQuery?: string;
}

export default function ReferenceLibrary({
  initialReference,
  initialForm = null,
  initialMode = 'overall',
  initialView = 'finder',
  initialQuery = '',
}: ReferenceLibraryProps) {
  const [view, setView] = useState<'finder' | 'browse'>(initialView);
  const [openedFinder, setOpenedFinder] = useState(initialView === 'finder');
  const [query, setQuery] = useState(initialQuery);
  const [filter, setFilter] = useState<Filter>('all');
  const references = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return PUBLISHED_REFERENCES.filter(reference => {
      const searchable = [reference.name, ...reference.aliases, ...reference.categories, reference.description].join(' ').toLowerCase();
      return matchesFilter(reference, filter) && (!keyword || searchable.includes(keyword));
    });
  }, [filter, query]);

  return (
    <>
      <div className="reference-view-switch" role="tablist" aria-label="命例使用方式">
        <button type="button" role="tab" aria-selected={view === 'finder'} data-active={view === 'finder'} onClick={() => {
          setOpenedFinder(true);
          setView('finder');
        }}>
          按生辰查找
        </button>
        <button type="button" role="tab" aria-selected={view === 'browse'} data-active={view === 'browse'} onClick={() => setView('browse')}>
          按姓名浏览
        </button>
      </div>

      {openedFinder && <div role="tabpanel" aria-label="按生辰查找" hidden={view !== 'finder'}>
        <BaziReferenceSearch initialForm={initialForm} initialReference={initialReference} initialMode={initialMode} />
      </div>}
      {view === 'browse' && <div role="tabpanel" aria-label="按姓名浏览">
      <div className="reference-library-tools">
        <label>
          <span>搜索命例</span>
          <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="姓名、领域或身份" />
        </label>
        <div role="group" aria-label="按出生时间精度筛选">
          {([
            ['all', '全部'],
            ['exact', '分钟记录'],
            ['rounded', '约时'],
            ['unknown', '时辰未知'],
          ] as const).map(([id, label]) => (
            <button key={id} type="button" data-active={filter === id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>
          ))}
        </div>
      </div>

      <p className="sr-only" role="status" aria-live="polite">找到 {references.length} 条命例</p>
      <div className="reference-library-grid">
        {references.map(reference => (
          <section key={`${reference.id}-${reference.revision}`} className="reference-library-item">
            <ReferenceSourceCard reference={reference} />
            <div className="reference-library-actions">
              <Link style={{ gridColumn: '1 / -1' }} href={`/references?ref=${encodeURIComponent(reference.id)}&revision=${reference.revision}`}>查相似命例</Link>
              <Link href={`/chart?ref=${reference.id}&revision=${reference.revision}`}>看紫微</Link>
              <Link href={`/bazi?ref=${reference.id}&revision=${reference.revision}`}>看八字</Link>
            </div>
          </section>
        ))}
        {references.length === 0 && <p className="reference-library-empty">没有符合当前条件的命例。</p>}
      </div>
      </div>}
    </>
  );
}
