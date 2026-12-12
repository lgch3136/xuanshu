import type { Metadata } from 'next';
import './globals.css';
import './workspace.css';
import './entry.css';
import './reading.css';
import './ziwei.css';
import './bazi.css';
import { ThemeProvider } from '@/components/ThemeProvider';
import { getSiteUrl } from '@/lib/shared/site-url';

const SITE_URL = getSiteUrl();

export const metadata: Metadata = {
  title: '玄枢 · 紫微斗数与八字命理工作台',
  description: '紫微斗数与子平八字排盘、岁运合参、命例对照和古籍研读工作台。',
  keywords: '玄枢, 紫微斗数, 八字, 子平八字, 四柱, 大运, 流年, 流月, 紫微斗数全集, 紫微斗数全书, 骨髓赋, 命盘, 命理, 14主星, 12宫位',
  metadataBase: new URL(SITE_URL),
  referrer: 'no-referrer',
  openGraph: {
    title: '玄枢 · 紫微斗数与八字命理工作台',
    description: '紫微斗数与子平八字排盘、岁运合参、命例对照和古籍研读工作台。',
    url: SITE_URL,
    siteName: '玄枢命理研究',
    locale: 'zh_CN',
    type: 'website',
  },
  // 站长平台验证（拿到 verification code 后填入对应字段，重新部署即可）
  verification: {
    // Google Search Console: 在 https://search.google.com/search-console 添加站点后获取
    google: process.env.NEXT_PUBLIC_GOOGLE_VERIFICATION || undefined,
    // Bing Webmaster Tools: 在 https://www.bing.com/webmasters 添加站点后获取
    other: {
      'msvalidate.01': process.env.NEXT_PUBLIC_BING_VERIFICATION || '',
      'baidu-site-verification': process.env.NEXT_PUBLIC_BAIDU_VERIFICATION || '',
      '360-site-verification': process.env.NEXT_PUBLIC_360_VERIFICATION || '',
    },
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" data-theme="light" suppressHydrationWarning>
      <head>
        <script src="/theme-init.js" />
      </head>
      <body className="min-h-screen">
        <ThemeProvider>
          <a className="skip-link" href="#main-content">跳到主要内容</a>
          <div id="main-content" tabIndex={-1}>{children}</div>
        </ThemeProvider>
      </body>
    </html>
  );
}
