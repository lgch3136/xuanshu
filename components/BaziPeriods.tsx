import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { atYear, MAX_YEAR, MIN_YEAR, type Observation, validObservation } from '@/lib/bazi/observation';
import type { BaziAuxiliaryPillarKey, BaziChart, GanZhiProfile } from '@/lib/bazi/types';
import { TenGodMark } from './BaziPillars';
import { baziCertainty } from '@/lib/bazi/certainty';

function PeriodStrip({ title, hint, active, children }: {
  title: string; hint: string; active?: number; children: ReactNode;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState(0);
  useEffect(() => {
    const row = track.current;
    if (!row) return;
    const checkEdges = () => {
      const previous = row.scrollLeft > 1;
      const next = row.scrollWidth - row.clientWidth - row.scrollLeft > 1;
      setEdges(Number(previous) + 2 * Number(next));
    };
    const reveal = () => {
      const card = row.querySelector<HTMLElement>('[aria-pressed=true]');
      if (!card) return checkEdges();
      const box = row.getBoundingClientRect();
      const selected = card.getBoundingClientRect();
      if (selected.left < box.left - 1 || selected.right > box.right + 1) {
        row.scrollLeft += selected.left - box.left + (selected.width - box.width) / 2;
      }
      checkEdges();
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(row);
    row.addEventListener('scroll', checkEdges, { passive: true });
    return () => {
      row.removeEventListener('scroll', checkEdges);
      observer.disconnect();
    };
  }, [active]);

  const move = (direction: number) => {
    const row = track.current;
    if (row) row.scrollBy({ left: direction * row.clientWidth * .8 });
  };
  return (
    <section className="bazi-periods" aria-label={title + '排布'}>
      <div className="bazi-luck-title">
        <h2>{title}</h2>
        <span>{hint}</span>
        {edges > 0 && <div className="bazi-track-actions">
          <button type="button" disabled={edges === 2} aria-label={'往前查看' + title} title={'往前查看' + title} onClick={() => move(-1)}><ChevronLeft size={16} /></button>
          <button type="button" disabled={edges === 1} aria-label={'往后查看' + title} title={'往后查看' + title} onClick={() => move(1)}><ChevronRight size={16} /></button>
        </div>}
      </div>
      <div className="bazi-period-track" ref={track} role="group" aria-label={title}>{children}</div>
    </section>
  );
}

type SelectPeriod = (target: Observation, column: BaziAuxiliaryPillarKey) => void;

function Period({ profile, label, detail, title, selected, onSelect, disabled, dayPending }: {
  profile: GanZhiProfile;
  dayPending: boolean;
  label: string;
  detail: string;
  title: string;
  selected: boolean;
  onSelect: () => void;
  disabled: boolean;
}) {
  return (
    <button type="button" className="bazi-period-card" title={title}
      aria-pressed={selected} onClick={onSelect} disabled={disabled}>
      <span>{label}</span>
      <small>{detail}</small>
      <span className="bazi-period-pair">
        <b data-element={profile.stemElement}>{profile.stem}</b>
        {!dayPending && <TenGodMark value={profile.tenGodStem} element={profile.stemElement} />}
      </span>
      <span className="bazi-period-pair">
        <b data-element={profile.branchElement}>{profile.branch}</b>
        {!dayPending && <TenGodMark value={profile.tenGodBranch} element={profile.branchElement} />}
      </span>
    </button>
  );
}

export default function BaziPeriods({ chart, current, loading, select }: {
  chart: BaziChart; current: Observation; loading: boolean; select: SelectPeriod;
}) {
  const { luck } = chart;
  const { dayPending, monthPending, estimatedStart } = baziCertainty(chart);
  const currentAnnualNote = luck.annualNotes.find(note => note.id === `annual-${luck.currentYear}`);
  const decades = luck.daYuns.filter(item => !item.isBeforeStart && item.startYear <= MAX_YEAR
    && item.endDateExclusive > MIN_YEAR + '-01-01');
  const decade = luck.currentDaYun;
  const startLabel = monthPending ? '待交节时刻确认' : estimatedStart ? '起运日期待核'
    : luck.startAgeText + ' · ' + luck.startSolar;
  return (
    <div className="bazi-luck-section">
      {luck.observationNote && <p className="bazi-notice">{luck.observationNote}</p>}
      {decades.length > 0 &&
        <PeriodStrip title="大运" active={decade?.index} hint={luck.direction + ' · ' + (estimatedStart
          ? '暂排，交运日期待核' : decade && !decade.isBeforeStart
          ? decade.ganZhi + '运 ' + decade.startDate + ' 起' : luck.startAgeText + '起运')}>
          {decades.map(period => {
            const [year, month, day] = period.startDate.split('-').map(Number);
            const start = year < MIN_YEAR ? { year: MIN_YEAR, month: 1, day: 1 } : { year, month, day };
            return <Period key={period.index} profile={period} dayPending={dayPending} label={period.startYear + '年'}
              detail={period.ageRange} selected={period.isCurrent}
              title={(estimatedStart ? '暂排 ' + period.yearRange : period.startDate + ' 起，至 ' + period.endDateExclusive + ' 前') + ' · 旬空 ' + period.xunKong}
              disabled={loading} onSelect={() => select(period.isCurrent ? current : { ...current, ...start }, 'dayun')} />;
          })}
        </PeriodStrip>}
      {luck.annualFortunes.length > 0 &&
        <PeriodStrip title="流年" active={current.year} hint={`各年 ${current.month} 月 ${current.day} 日 · 立春换年`}>
          {luck.annualFortunes.map(year =>
            <Period key={year.year} profile={year} dayPending={dayPending} label={year.year + '年'} detail={'虚岁' + year.age}
              title={(estimatedStart ? '暂排大运 ' : '大运 ') + year.daYunGanZhi + ' · 旬空 ' + year.xunKong}
              selected={year.year === current.year} disabled={loading}
              onSelect={() => select(atYear(current, year.year), 'liunian')} />)}
        </PeriodStrip>}
      {luck.monthlyFortunes.length > 0 &&
        <PeriodStrip title="流月" active={luck.currentLiuYue?.month} hint="按节气分月 · 其余月取 15 日">
          {luck.monthlyFortunes.map(month => {
            const target = month.isCurrent ? current : {
              ...current, year: month.representativeYear, month: month.representativeMonth, day: month.representativeDay,
            };
            return <Period key={month.month} profile={month} dayPending={dayPending} label={month.monthName + '月'}
              detail={target.month + '月' + target.day + '日'}
              title={`${target.year} 年 · 流年 ${month.annualGanZhi} · 旬空 ${month.xunKong}`}
              selected={month.isCurrent} disabled={loading || !validObservation(target)}
              onSelect={() => select(target, 'liuyue')} />;
          })}
        </PeriodStrip>}
      <dl className="bazi-luck-data">
        <div><dt>起运</dt><dd>{startLabel}</dd></div>
        <div><dt>流日 · 流时</dt><dd>{luck.currentLiuRi?.ganZhi ?? '待定'} · {luck.currentLiuShi?.ganZhi ?? '待定'}</dd></div>
      </dl>
      <div className="bazi-timing-notes">
        {dayPending && <p className="bazi-empty-note">日主待确认，保留岁运干支，暂不取十神。</p>}
        {!dayPending && !estimatedStart && chart.luck.currentDaYunNote && (
          <article className="bazi-timing-note" data-current="true">
            <span>{chart.luck.currentDaYunNote.label}</span>
            <strong>{chart.luck.currentDaYunNote.ganZhi} · {chart.luck.currentDaYunNote.tenGod}</strong>
            <p>{chart.luck.currentDaYunNote.theme}</p>
            <em>{chart.luck.currentDaYunNote.elementTone}</em>
            <small>{chart.luck.currentDaYunNote.caution}</small>
          </article>
        )}
        {!dayPending && currentAnnualNote && (
          <article className="bazi-timing-note">
            <span>{currentAnnualNote.label}</span>
            <strong>{currentAnnualNote.ganZhi} · {currentAnnualNote.tenGod}</strong>
            <p>{currentAnnualNote.theme}</p>
            <em>{currentAnnualNote.opportunity}</em>
            <small>{currentAnnualNote.caution}</small>
          </article>
        )}
      </div>
    </div>
  );
}
