import Link from 'next/link';
import { notFound } from 'next/navigation';

export const metadata = {
  title: '账户中心预览 · 玄枢',
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';

const ACCOUNT_SECTIONS = [
  ['身份与安全', '游客', '登录、会话管理和设备退出将在身份服务接入后开放'],
  ['会员与点数', '免费层', '展示当前权益、点数余额、续期日和取消续费状态'],
  ['订单与退款', '暂无订单', '按账户隔离查看订单、付款、退款和发票摘要'],
  ['数据与隐私', '尚未开放', '账户上线后支持发起数据导出与账户删除申请'],
] as const;

export default function AccountPreviewPage() {
  if (process.env.NODE_ENV === 'production' && process.env.XUANSHU_COMMERCE_PREVIEW !== '1') notFound();

  return (
    <main className="commerce-page account-preview-page">
      <nav className="commerce-nav" aria-label="账户页导航">
        <Link href="/">首页</Link>
        <Link href="/membership">会员方案</Link>
      </nav>
      <header className="account-preview-head">
        <div>
          <span>账户中心</span>
          <h1>当前为游客访问</h1>
        </div>
        <strong>身份服务未接入</strong>
      </header>
      <section className="account-preview-list" aria-label="账户管理模块">
        {ACCOUNT_SECTIONS.map(([name, state, note]) => (
          <article key={name}>
            <h2>{name}</h2>
            <strong>{state}</strong>
            <p>{note}</p>
          </article>
        ))}
      </section>
      <footer className="account-preview-foot">
        <span>账户数据与命盘数据分开管理</span>
        <p>正式开放前会先完成登录会话、权限、支付沙箱、退款与隐私流程验证。</p>
      </footer>
    </main>
  );
}
