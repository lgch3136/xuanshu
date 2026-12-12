import Link from 'next/link';

export const metadata = { title: '服务说明 · 玄枢', description: '玄枢服务范围与使用边界' };

export default function TermsPage() {
  return (
    <main className="mystic-page legal-page">
      <header className="legal-header">
        <Link href="/">‹ 返回首页</Link>
        <span>玄枢 · 服务说明</span>
      </header>

      <article className="legal-content">
        <h1>服务说明</h1>
        <p className="legal-updated">最后更新：2026年7月</p>

        <h2>1. 玄枢提供什么</h2>
        <p>玄枢提供紫微斗数、子平八字、双盘合参、古籍检索和智能辅助解读。盘面计算与文字整理用于传统文化学习和自我观察，不代表事实预测。</p>

        <h2>2. 结果应如何理解</h2>
        <p>出生时间、历法边界、流派口径和资料完整度都会影响结果。页面会尽量标出暂排、估算、待校勘和模型降级等状态；这些状态下不应作确定判断。</p>

        <h2>3. 智能解读的边界</h2>
        <p>智能模型可能出现遗漏、误读或表述过度。请优先核对盘面数据和页面列出的依据。涉及健康、法律、投资、心理支持、婚恋去留或其他重大事项，应使用现实信息并咨询相应专业人士。</p>

        <h2>4. 合理使用</h2>
        <p>请勿利用本站骚扰他人、散播恐吓式断语、冒充专业意见，或在未经同意的情况下公开他人的出生资料与命盘。分享内容前，请自行检查链接和截图中是否含有个人信息。</p>

        <h2>5. 内容与来源</h2>
        <p>站内古籍资料包含原典整理、原则概括和待校勘条目。标为“原则概括”或“待校勘”的内容不能当作逐字原文引用。第三方资料与模型服务的权利归相应权利人所有。</p>

        <h2>6. 服务变化</h2>
        <p>本地模型状态、外部模型可用性、古籍收录和排盘能力可能随版本更新。系统不可用时会尽量显示本地结果或明确错误，不保证所有外部服务持续可用。</p>

        <footer className="legal-footer">
          <Link href="/privacy">隐私说明</Link>
          <Link href="/">返回首页</Link>
        </footer>
      </article>
    </main>
  );
}
