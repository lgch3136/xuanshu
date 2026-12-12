import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DEFAULT_PRODUCT_CATALOG, formatCatalogPrice, validateProductCatalog } from '@/lib/billing';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: '商业化控制台草案 · 玄枢',
  robots: { index: false, follow: false },
};

const READINESS = [
  ['领域状态机', '已验证', '订单、支付和退款只允许向前转换'],
  ['点数账本', '已验证', '追加写入、预留、结算、释放和幂等规则'],
  ['账户与会员数据', '已定义', '身份、会话摘要、角色、订阅、用量和隐私请求已建模'],
  ['金额与退款约束', '已定义', '支付必须匹配订单，同订单单一成功支付，退款不得超额'],
  ['PostgreSQL 迁移', '待演练', '迁移与触发器已定义，尚未在生产数据库实际执行'],
  ['用户身份与权限', '未接入', '未选择生产身份供应商，管理端不对外开放'],
  ['支付渠道', '未接入', '回调验签与本地核对契约已建立，尚无商户凭据、渠道适配器和沙箱对账'],
  ['AI 计量', '未接入', '尚未把模型用量与点数预留/结算串联'],
] as const;

function productDescription(product: (typeof DEFAULT_PRODUCT_CATALOG.products)[number]): string {
  if (product.kind === 'subscription') return `月度权益 · ${product.recurringCreditAmount} 次 AI/月`;
  if (product.kind === 'lifetime_access') return `终身权益 · 附赠 ${product.bonusCreditAmount} 次 AI`;
  return product.creditAmount === 1 ? '单次 AI 解读' : `${product.creditAmount} 点数包`;
}

export default function BillingAdminPreviewPage() {
  if (process.env.NODE_ENV === 'production' && process.env.XUANSHU_ADMIN_PREVIEW !== '1') notFound();
  const showCommercePreview = process.env.NODE_ENV !== 'production' || process.env.XUANSHU_COMMERCE_PREVIEW === '1';
  const issues = validateProductCatalog(DEFAULT_PRODUCT_CATALOG);

  return (
    <main className="billing-admin-page">
      <header className="billing-admin-header">
        <div>
          <span>内部只读 · 未接真实支付</span>
          <h1>商业化控制台草案</h1>
          <p>
            <Link href="/">首页</Link>
            {showCommercePreview && <>{' · '}<Link href="/membership">查看前台会员方案</Link>{' · '}<Link href="/account">查看账户中心</Link></>}
          </p>
        </div>
        <strong data-ready={issues.length === 0}>{issues.length === 0 ? '目录格式通过 · 收款未开放' : `${issues.length} 项目录问题`}</strong>
      </header>

      <section className="billing-admin-band" aria-labelledby="billing-products-heading">
        <div>
          <span>产品目录</span>
          <h2 id="billing-products-heading">商品状态与预览价格</h2>
        </div>
        <div className="billing-admin-table" role="table" aria-label="付费产品草案">
          <div role="row" className="billing-admin-table-head"><span>产品</span><span>类型</span><span>状态</span><span>价格</span></div>
          {DEFAULT_PRODUCT_CATALOG.products.map(product => (
            <div role="row" key={product.id}>
              <strong>{product.name}</strong>
              <span>{productDescription(product)}</span>
              <span>{product.status}</span>
              <span>{formatCatalogPrice(product.price)}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="billing-admin-band" aria-labelledby="billing-plans-heading">
        <div>
          <span>权益层级</span>
          <h2 id="billing-plans-heading">免费能力保留，AI 用量单独计量</h2>
        </div>
        <div className="billing-admin-table billing-plan-table" role="table" aria-label="账户权益层级">
          <div role="row" className="billing-admin-table-head"><span>层级</span><span>命盘保存</span><span>首次 AI</span><span>每月 AI</span></div>
          {DEFAULT_PRODUCT_CATALOG.accessPlans.map(plan => (
            <div role="row" key={plan.id}>
              <strong>{plan.id}</strong>
              <span>{plan.limits.savedCharts === 'unlimited' ? '不限' : plan.limits.savedCharts}</span>
              <span>{plan.limits.signupAiCredits}</span>
              <span>{plan.limits.monthlyAiCredits}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="billing-admin-band" aria-labelledby="billing-readiness-heading">
        <div>
          <span>上线闸门</span>
          <h2 id="billing-readiness-heading">真实收款前必须全部完成</h2>
        </div>
        <div className="billing-readiness-list">
          {READINESS.map(([name, status, note]) => (
            <article key={name} data-status={status}>
              <strong>{name}</strong>
              <span>{status}</span>
              <p>{note}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
