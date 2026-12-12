import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DEFAULT_PRODUCT_CATALOG, formatCatalogPrice } from '@/lib/billing';

export const metadata = {
  title: '会员与单次解读 · 玄枢',
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';

const PLAN_COPY = {
  guest: {
    name: '游客免费',
    note: '无需登录',
    features: ['紫微与八字排盘', '本地基础摘要', '古籍与知识库'],
  },
  registered_free: {
    name: '注册免费',
    note: '账户功能开放后',
    features: ['免费功能全部保留', '云端保存 10 张命盘', '首次 3 次 AI 解读'],
  },
  member_monthly: {
    name: '月度会员',
    note: '每月续期',
    features: ['云端保存 200 张命盘', '每月 30 次 AI 解读', '报告导出与客户档案'],
  },
  member_lifetime: {
    name: '终身会员',
    note: '一次开通',
    features: ['命盘与报告功能永久解锁', '命盘保存不限数量', 'AI 解读按点数使用'],
  },
} as const;

export default function MembershipPreviewPage() {
  if (process.env.NODE_ENV === 'production' && process.env.XUANSHU_COMMERCE_PREVIEW !== '1') notFound();
  const showAdminPreview = process.env.NODE_ENV !== 'production' || process.env.XUANSHU_ADMIN_PREVIEW === '1';

  return (
    <main className="commerce-page">
      <nav className="commerce-nav" aria-label="会员页导航">
        <Link href="/">首页</Link>
        <div>
          <Link href="/account">账户中心</Link>
          {showAdminPreview && <Link href="/admin/billing">内部控制台</Link>}
        </div>
      </nav>

      <header className="commerce-hero">
        <span>付费方案预览</span>
        <h1>会员与单次解读</h1>
        <p>排盘、基础摘要和古籍阅读保持免费。付费部分用于模型解读、云端管理和报告工作流。</p>
        <strong>当前不接受付款</strong>
      </header>

      <section className="commerce-plan-band" aria-label="会员权益对比">
        {DEFAULT_PRODUCT_CATALOG.accessPlans.map(plan => {
          const copy = PLAN_COPY[plan.id];
          return (
            <article key={plan.id} data-plan={plan.id}>
              <div>
                <span>{copy.note}</span>
                <h2>{copy.name}</h2>
              </div>
              <ul>
                {copy.features.map(feature => <li key={feature}>{feature}</li>)}
              </ul>
            </article>
          );
        })}
      </section>

      <section className="commerce-purchase-band">
        <div>
          <span>灵活使用</span>
          <h2>单次解读与会员方案预览</h2>
        </div>
        <div className="commerce-product-list">
          {DEFAULT_PRODUCT_CATALOG.products.filter(product => product.status !== 'retired').map(product => (
            <div key={product.id}>
              <strong>{product.kind === 'credit_pack' ? '单次 AI 解读' : product.kind === 'subscription' ? '月度会员' : '终身会员'}</strong>
              <span>{product.kind === 'credit_pack' ? `${product.creditAmount} 次解读` : product.kind === 'subscription' ? `${product.recurringCreditAmount} 次 / 月` : `附赠 ${product.bonusCreditAmount} 次`}</span>
              <em>{product.status === 'active' ? formatCatalogPrice(product.price) : '尚未开放'}</em>
            </div>
          ))}
        </div>
      </section>

      <footer className="commerce-footnote">
        <strong>终身会员不等于无限 AI</strong>
        <p>终身权益永久解锁命盘管理、报告和工具能力；AI 模型仍按实际使用扣除点数。</p>
      </footer>
    </main>
  );
}
