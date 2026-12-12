import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mystic-page state-page">
      <section className="state-panel">
        <span>页面未找到</span>
        <h1>这里暂时没有内容</h1>
        <p>链接可能已失效，也可能是地址输入有误。你可以返回首页，或直接进入统一排盘入口。</p>
        <div>
          <Link href="/">返回首页</Link>
          <Link href="/chart">进入排盘</Link>
        </div>
      </section>
    </main>
  );
}
