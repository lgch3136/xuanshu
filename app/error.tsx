'use client';

import Link from 'next/link';
import { useEffect } from 'react';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mystic-page state-page">
      <section className="state-panel" role="alert">
        <span>页面暂时无法打开</span>
        <h1>刚才的内容没有顺利打开</h1>
        <p>你的本地命盘资料不会因此被清除。可以先重新载入；若仍未恢复，再回到首页重新进入。</p>
        <div>
          <button type="button" onClick={reset}>重新载入</button>
          <Link href="/">返回首页</Link>
        </div>
      </section>
    </main>
  );
}
