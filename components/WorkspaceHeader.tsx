'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, Columns4, Compass, ContactRound, Home, Moon, Sun, Users } from 'lucide-react';
import { useTheme } from './ThemeProvider';
import type { ReactNode } from 'react';

interface WorkspaceHeaderProps {
  active?: 'home' | 'ziwei' | 'bazi';
  ziweiHref?: string;
  baziHref?: string;
  actions?: ReactNode;
}

export default function WorkspaceHeader({ active, ziweiHref = '/chart', baziHref = '/chart?view=bazi', actions }: WorkspaceHeaderProps) {
  const { theme, toggle } = useTheme();
  const pathname = usePathname();
  const links = [
    { href: '/', label: '工作台', icon: Home, selected: active === 'home' },
    { href: ziweiHref, label: '紫微', icon: Compass, selected: active === 'ziwei' },
    { href: baziHref, label: '八字', icon: Columns4, selected: active === 'bazi' },
    { href: '/heming', label: '合盘', icon: Users, selected: pathname === '/heming' },
    { href: '/references', label: '命例', icon: ContactRound, selected: pathname === '/references' },
    { href: '/library', label: '古籍', icon: BookOpen, selected: pathname.startsWith('/library') },
  ];

  return (
    <header className="workspace-header">
      <Link href="/" className="workspace-brand" aria-label="玄枢工作台">
        <span aria-hidden="true"><Compass size={26} strokeWidth={1.35} /></span><strong>玄枢</strong>
      </Link>
      <nav aria-label="主要导航" className="workspace-nav">
        {links.map(({ href, label, icon: Icon, selected }) => (
          <Link key={label} href={href} prefetch={href.includes('?') ? false : undefined} aria-current={selected ? 'page' : undefined}>
            <Icon size={16} aria-hidden="true" /><span>{label}</span>
          </Link>
        ))}
      </nav>
      <div className="workspace-actions">
        {actions}
        <button type="button" className="workspace-icon" onClick={toggle} title={theme === 'dark' ? '切换浅色' : '切换深色'} aria-label={theme === 'dark' ? '切换浅色' : '切换深色'}>
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>
    </header>
  );
}
