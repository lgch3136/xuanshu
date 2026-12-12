'use client';

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, BookOpen, ArrowRight, Library, Search, Users, Trash2, ChevronDown, Settings2 } from 'lucide-react';
import BirthForm from '@/components/BirthForm';
import WorkspaceHeader from '@/components/WorkspaceHeader';
import { useHistory } from '@/lib/ziwei/history';
import type { todayAlmanac } from '@/lib/shared/almanac';
import { getShanghaiDateParts } from '@/lib/shared/shanghai-date';
import { formatBirthFormTime, formToSearchParams } from '@/lib/ziwei/share';

const RESOURCES = [
  { href: '/references', icon: Search, title: '相似命例', detail: '古今人物 · 生辰对照' },
  { href: '/heming', icon: Users, title: '紫微合盘', detail: '感情 · 合作 · 亲缘' },
  { href: '/library', icon: BookOpen, title: '古籍研读', detail: '紫微典籍 · 子平文献' },
  { href: '/knowledge', icon: Library, title: '星曜辞典', detail: '星曜 · 宫位 · 四化' },
];

export default function HomeWorkspace({ today }: { today: ReturnType<typeof todayAlmanac> }) {
  const router = useRouter();
  const [mode, setMode] = useState<'ziwei' | 'bazi'>('ziwei');
  const [opening, startOpening] = useTransition();
  const { history, enabled, setEnabled, remove, clear } = useHistory();
  const [all, setAll] = useState(false);
  const [managing, setManaging] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const recent = all || managing ? history : history.slice(0, 3);

  useEffect(() => {
    const checkDate = () => {
      if (document.visibilityState !== 'visible') return;
      const { year, month, day } = getShanghaiDateParts();
      if ([year, month, day].join('-') !== today.date.split('-').map(Number).join('-')) router.refresh();
    };
    const id = setInterval(checkDate, 60000);
    document.addEventListener('visibilitychange', checkDate);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', checkDate);
    };
  }, [today.date, router]);

  return (
    <main className="home-workspace">
      <WorkspaceHeader active="home" />
      <div className="home-content">
        <div className="home-grid">
          <section className="home-birth" aria-labelledby="new-chart-title">
            <div className="workspace-section-heading">
              <h1 id="new-chart-title">新建命盘</h1>
              <div className="workspace-segment" role="group" aria-label="选择排盘类型">
                <button type="button" aria-pressed={mode === 'ziwei'} onClick={() => setMode('ziwei')}>紫微斗数</button>
                <button type="button" aria-pressed={mode === 'bazi'} onClick={() => setMode('bazi')}>四柱八字</button>
              </div>
            </div>
            <BirthForm
              onSubmit={(_info, form) => {
                startOpening(() => router.push((mode === 'bazi' ? '/bazi?' : '/chart?') + formToSearchParams(form)));
              }}
              loading={opening}
              submitLabel={mode === 'ziwei' ? '紫微排盘' : '八字排盘'}
              loadingLabel="正在打开命盘…"
            />
            <div className="home-retention">
              <label><input type="checkbox" checked={enabled} onChange={event => setEnabled(event.target.checked)} />在此浏览器保存最近命盘</label>
              <Link href="/methodology">排盘依据<ArrowUpRight size={14} /></Link>
            </div>
          </section>
          <div className="home-side">
            <aside className="home-almanac" aria-label="今日历法">
              <Image src="/images/xuanshu-celestial-cool-v2.png" fill sizes="(max-width: 760px) 95vw, 580px" alt="" priority />
              <div>
                <time dateTime={today.date}>{today.dateLabel} · 北京时间</time>
                <strong>{today.lunarDate}{today.term && <em>{today.term}</em>}</strong>
                <p>{today.dayPillar}日<span />{today.nextTerm} · {today.nextDate}</p>
              </div>
            </aside>
            <section className="home-recent" aria-labelledby="recent-chart-title">
              <div className="workspace-section-heading">
                <h2 id="recent-chart-title">最近命盘</h2>
                {history.length > 0 &&
                  <button type="button" className="home-manage" aria-expanded={managing}
                    onClick={() => { setManaging(!managing); setDeleting(null); }}>
                    <Settings2 size={15} />{managing ? '完成' : '管理'}
                  </button>}
              </div>
              {recent.length ? <>
                <ul className="recent-chart-list">
                  {recent.map(entry => {
                    const query = formToSearchParams(entry.form).toString();
                    const label = entry.form.name.trim();
                    return (
                      <li key={entry.id}>
                        <span className="recent-chart-mark" aria-hidden="true">{Array.from(label)[0] || '命'}</span>
                        <div>
                          <strong>{label || '未命名命盘'}</strong>
                          <p>{entry.form.year}.{entry.form.month}.{entry.form.day} · {formatBirthFormTime(entry.form)} · {entry.form.gender === 'male' ? '男' : '女'}{entry.form.city && ' · ' + entry.form.city}</p>
                        </div>
                        {managing ? <div className="home-delete">
                          {deleting === entry.id
                            ? <><button type="button" onClick={() => setDeleting(null)}>取消</button>
                              <button type="button" onClick={() => { remove(entry.id); setDeleting(null); if (history.length === 1) setManaging(false); }}>确认删除</button></>
                            : <button type="button" onClick={() => setDeleting(entry.id)} aria-label={'删除' + entry.label} title="删除本机记录"><Trash2 size={16} /></button>}
                        </div> : <div className="recent-chart-links">
                          <Link href={'/chart?' + query} prefetch={false} aria-label={'查看' + entry.label + '的紫微命盘'}>紫微<ArrowUpRight size={13} /></Link>
                          <Link href={'/bazi?' + query} prefetch={false} aria-label={'查看' + entry.label + '的八字四柱'}>八字<ArrowUpRight size={13} /></Link>
                        </div>}
                      </li>
                    );
                  })}
                </ul>
                {history.length > 3 && !managing && <button className="home-manage" type="button" aria-expanded={all} onClick={() => setAll(!all)}>
                  {all ? '收起' : '全部 ' + history.length + ' 张'}<ChevronDown size={14} />
                </button>}
                {managing && history.length > 1 && <div className="home-delete">
                  {deleting === 'clear-all' ? <>
                    <span>清空本机紫微和八字记录？</span>
                    <button type="button" onClick={() => setDeleting(null)}>取消</button>
                    <button type="button" onClick={() => { clear(); setManaging(false); setDeleting(null); }}>确认清空</button>
                  </> : <button type="button" onClick={() => setDeleting('clear-all')}>清空本机记录</button>}
                </div>}
              </> : <div className="home-empty">
                <span>{enabled ? '还没有最近命盘' : '未开启本机保存'}</span>
                <Link href={(mode === 'ziwei' ? '/chart' : '/bazi') + '?ref=steve-jobs&revision=1'} prefetch={false}>
                  看乔布斯的{mode === 'ziwei' ? '紫微盘' : '八字盘'}<ArrowRight size={15} />
                </Link>
              </div>}
            </section>
            <section className="home-resources" aria-labelledby="resources-title">
              <div className="workspace-section-heading"><h2 id="resources-title">资料与研读</h2></div>
              <div className="home-resource-grid">
                {RESOURCES.map(({ href, icon: Icon, title, detail }) => (
                  <Link href={href} key={href}>
                    <Icon size={22} strokeWidth={1.5} aria-hidden="true" />
                    <div><strong>{title}</strong><span>{detail}</span></div>
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </section>
          </div>
        </div>
        <footer className="workspace-footer">
          <p>传统文化研习参考，不替代现实判断与专业意见。</p>
          <div><Link href="/privacy">隐私</Link><Link href="/terms">服务说明</Link></div>
        </footer>
      </div>
    </main>
  );
}
