'use client';

/**
 * 古籍库搜索框 — client component
 *
 * 输入 → 实时搜索 → 跳转 /library/search?q=xxx
 */

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

export default function LibrarySearch({ initialQuery = '' }: { initialQuery?: string }) {
  const [q, setQ] = useState(initialQuery.slice(0, 80));
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const submit = () => {
    const query = q.trim();
    if (!query) return;
    startTransition(() => {
      router.push(`/library/search?q=${encodeURIComponent(query)}`);
    });
  };

  return (
    <form className="library-search-form" onSubmit={event => { event.preventDefault(); submit(); }} style={{
      display: 'flex',
      gap: '8px',
      padding: '6px',
      background: 'var(--bg-card)',
      border: '1px solid rgba(47,113,136,0.24)',
      borderRadius: '8px',
      boxShadow: '0 18px 42px rgba(16,48,60,0.10)',
    }}>
      <input
        type="search"
        aria-label="搜索紫微与八字古籍资料"
        maxLength={80}
        value={q}
        onChange={e => setQ(e.target.value.slice(0, 80))}
        placeholder="搜索紫微或八字资料，如：化忌 / 月令 / 十神 / 调候"
        style={{
          flex: 1,
          minWidth: 0,
          padding: '10px 14px',
          border: 'none',
          outline: 'none',
          fontSize: '14px',
          color: 'var(--tx-0)',
          background: 'transparent',
        }}
      />
      <button
        type="submit"
        disabled={isPending || !q.trim()}
        style={{
          padding: '10px 22px',
          borderRadius: '8px',
          border: 'none',
          background: 'var(--ac)',
          color: 'var(--tx-inv)',
          fontSize: '13px',
          fontWeight: 600,
          letterSpacing: 0,
          whiteSpace: 'nowrap',
          flexShrink: 0,
          cursor: q.trim() ? 'pointer' : 'not-allowed',
          opacity: q.trim() ? 1 : 0.5,
        }}
      >
        {isPending ? '…' : '搜索'}
      </button>
    </form>
  );
}
