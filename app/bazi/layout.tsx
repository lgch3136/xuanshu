import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: '玄枢八字 · 子平八字命理工作台',
  description: '以四柱、十神、藏干、五行气势、大运流年和本地子平典籍资料卡为依据的八字命理工作台。',
  openGraph: {
    title: '玄枢八字 · 子平八字命理工作台',
    description: '四柱排盘、岁运快读、典籍依据与八字追问研读。',
  },
};

export default function BaziLayout({ children }: { children: ReactNode }) {
  return children;
}
