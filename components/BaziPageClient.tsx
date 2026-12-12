'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { CalendarDays, ChevronLeft, ChevronRight, Pencil, Pin, PinOff, Plus, Share2 } from 'lucide-react';
import WorkspaceHeader from './WorkspaceHeader';
import BaziPillars from './BaziPillars';
import BaziPeriods from './BaziPeriods';
import BaziChatPanel from './BaziChatPanel';
import { BaziCurve, BaziElements, BaziRelations, BaziSimilarCases } from './BaziAnalysis';
import ReferenceSourceCard from './ReferenceSourceCard';
import type { BirthFormState } from './BirthForm';
import { useHistory } from '@/lib/ziwei/history';
import { formatBirthFormTime, formToSearchParams } from '@/lib/ziwei/share';
import { getShanghaiDateTimeParts } from '@/lib/shared/shanghai-date';
import { getFamousReference } from '@/lib/references';
import type { BaziChart, BaziInsight, BaziAuxiliaryPillarKey } from '@/lib/bazi/types';
import {
  atYear, dateText, timeText, observationFields, observationInput, observationOf, shiftObservation,
  validObservation, writeObservation, MIN_YEAR, MAX_YEAR, type Observation,
} from '@/lib/bazi/observation';

const ShareModal = dynamic(() => import('./ShareModal'));
const BaziStudy = dynamic(() => import('./BaziStudy'), {
  loading: () => <p role="status">正在展开研读资料…</p>,
});

const MODULES = [
  { id: 'bazi-dayun', label: '岁运' },
  { id: 'bazi-evidence', label: '五行' },
  { id: 'bazi-relations', label: '合冲' },
  { id: 'bazi-curve', label: '趋势' },
  { id: 'bazi-cases', label: '命例' },
  { id: 'bazi-study', label: '研读' },
] as const;

type ModuleId = (typeof MODULES)[number]['id'];
type MobileView = 'chart' | 'reading';
type Column = BaziAuxiliaryPillarKey;

function ObservationPicker({ current, loading, update, onClose }: {
  current: Observation; loading: boolean; update: (value: Observation, column?: Column) => void;
  onClose: () => void;
}) {
  const [date, setDate] = useState(dateText(current));
  const [time, setTime] = useState(timeText(current));
  const value = observationInput(date, time);
  const step = (hours: number, label: string) => {
    const target = value && shiftObservation(value, hours);
    return <button type="button" title={label} aria-label={label}
      disabled={!target || !validObservation(target) || loading}
      onClick={() => { if (target) update(target, Math.abs(hours) === 24 ? 'liuri' : 'liushi'); }}>
      {hours < 0 ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
    </button>;
  };
  return (
    <form className="bazi-observe" id="bazi-observe" onSubmit={event => {
      event.preventDefault();
      if (value) update(value);
    }} onKeyDown={event => { if (event.key === 'Escape') onClose(); }}>
      <div>
        <label htmlFor="bazi-date">观察日期</label>
        <div>{step(-24, '前一天')}
          <input id="bazi-date" type="date" required value={date} min={MIN_YEAR + '-01-01'} max={MAX_YEAR + '-12-31'}
            disabled={loading} onChange={event => setDate(event.target.value)} />
          {step(24, '后一天')}</div>
      </div>
      <div>
        <label htmlFor="bazi-time">北京时间</label>
        <div>{step(-2, '上一时辰')}
          <input id="bazi-time" type="time" required value={time} disabled={loading} onChange={event => setTime(event.target.value)} />
          {step(2, '下一时辰')}</div>
      </div>
      <div className="bazi-observe-actions">
        <button type="button" disabled={loading} onClick={() => update(getShanghaiDateTimeParts())}>此刻</button>
        <button type="button" disabled={loading} onClick={onClose}>取消</button>
        <button type="submit" disabled={!value || loading}>更新岁运</button>
      </div>
    </form>
  );
}

interface BaziPageClientProps {
  initialChart: BaziChart;
  initialForm: BirthFormState;
  initialInsightId: BaziInsight['id'];
  invalidObservation: boolean;
}

export default function BaziPageClient({ initialChart, initialForm: form, invalidObservation, initialInsightId }: BaziPageClientProps) {
  const [chart, setChart] = useState(initialChart);
  const [activeInsight, setActiveInsight] = useState(initialInsightId);
  const [activeModule, setActiveModule] = useState<ModuleId>('bazi-dayun');
  const [mobileView, setMobileView] = useState<MobileView>('chart');
  const [pinned, setPinned] = useState(true);
  const [openPicker, setOpenPicker] = useState(invalidObservation);
  const [badDate, setBadDate] = useState(invalidObservation);
  const [sharing, setSharing] = useState(false);
  const [aiDraft, setAiDraft] = useState({ id: 0, text: '' });
  const [visible, setVisible] = useState<Column[]>(['dayun', 'liunian', 'liuyue']);
  const [pending, setPending] = useState<Observation | null>(null);
  const [failed, setFailed] = useState<{ target: Observation; column?: Column }>();
  const request = useRef<AbortController | null>(null);
  const pickerButton = useRef<HTMLButtonElement>(null);
  const pane = useRef<HTMLDivElement>(null);
  const { save } = useHistory();
  const { luck } = chart;
  const current = observationOf(luck);
  const loading = Boolean(pending);
  const displayPillars = [...chart.pillars, ...luck.auxiliaryPillars.filter(pillar => visible.includes(pillar.key))];
  const reference = chart.birthInfo.referenceId
    ? getFamousReference(chart.birthInfo.referenceId, chart.birthInfo.referenceRevision) : undefined;

  const birthParams = () => reference
    ? new URLSearchParams({ ref: reference.id, revision: String(reference.revision) })
    : formToSearchParams(form);
  const ziweiUrl = '/chart?' + birthParams();
  const changeBirthUrl = '/chart?view=bazi&intent=edit' + (reference ? '' : '&' + birthParams());
  const shareParams = birthParams();
  writeObservation(shareParams, current);
  shareParams.set('insight', activeInsight);
  const shareUrl = '/bazi?' + shareParams;

  useEffect(() => {
    if (!reference) save(form);
  }, [form, reference, save]);

  useEffect(() => {
    const restore = () => {
      const id = window.location.hash.slice(1);
      setMobileView(id === 'bazi-ai' ? 'reading' : 'chart');
      if (id !== 'bazi-ai') setActiveModule(MODULES.find(item => item.id === id)?.id ?? 'bazi-dayun');
    };
    restore();
    window.addEventListener('hashchange', restore);
    return () => {
      window.removeEventListener('hashchange', restore);
      request.current?.abort();
    };
  }, []);

  // Date, URL and AI context all follow the last successful chart, never a draft.
  useEffect(() => {
    if (!badDate && (window.location.pathname + window.location.search) !== shareUrl) {
      window.history.replaceState(window.history.state, '', shareUrl + window.location.hash);
    }
  }, [shareUrl, badDate]);

  const reveal = (column?: Column) => {
    if (column) setVisible(prior => prior.includes(column) ? prior : [...prior, column]);
  };
  const closePicker = () => {
    setOpenPicker(false);
    pickerButton.current?.focus({ preventScroll: true });
  };
  const update = async (target: Observation, column?: Column) => {
    if (!validObservation(target) || request.current) return;
    setFailed(undefined);
    if (dateText(current) === dateText(target) && timeText(current) === timeText(target)) {
      reveal(column);
      setBadDate(false);
      if (openPicker) closePicker();
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    const timer = window.setTimeout(() => controller.abort('timeout'), 20000);
    setPending(target);
    try {
      const result = await fetch('/api/bazi?cases=skip', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
        body: JSON.stringify({ ...chart.birthInfo, ...observationFields(target) }),
      });
      if (!result.ok) throw new Error('chart');
      const next: BaziChart = await result.json();
      controller.signal.throwIfAborted();
      if (!next.luck || !next.pillars?.length) throw new Error('chart');
      setChart({ ...next, similarCases: chart.similarCases });
      setBadDate(false);
      reveal(column);
      setAiDraft(previous => ({ id: previous.id, text: '' }));
      if (openPicker && !column) closePicker();
    } catch {
      if (!controller.signal.aborted || controller.signal.reason === 'timeout') setFailed({ target, column });
    } finally {
      window.clearTimeout(timer);
      request.current = null;
      setPending(null);
    }
  };

  const selectModule = (id: ModuleId) => {
    setActiveModule(id);
    window.history.replaceState(window.history.state, '', '#' + id);
    const panel = pane.current;
    if (panel && panel.scrollTop > 0) panel.scrollTop = 0;
  };
  const toggleMobileView = (next: MobileView) => {
    setMobileView(next);
    const hash = next === 'reading' ? 'bazi-ai' : activeModule;
    window.history.replaceState(window.history.state, '', '#' + hash);
    if (window.matchMedia('(max-width: 1100px)').matches) window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleMobileViewKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    currentView: MobileView,
  ) => {
    let nextView: MobileView | null = null;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextView = currentView === 'chart' ? 'reading' : 'chart';
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextView = currentView === 'chart' ? 'reading' : 'chart';
    } else if (event.key === 'Home') {
      nextView = 'chart';
    } else if (event.key === 'End') {
      nextView = 'reading';
    }
    if (!nextView) return;

    event.preventDefault();
    toggleMobileView(nextView);
    requestAnimationFrame(() => {
      document.getElementById(`bazi-mobile-${nextView}-tab`)?.focus();
    });
  };

  const time = `${dateText(current)} ${timeText(current)}`;
  const location = form.city || form.province;
  return (
    <main className="bazi-shell">
      <WorkspaceHeader active="bazi" ziweiHref={ziweiUrl} baziHref={shareUrl} actions={<>
        <Link href={changeBirthUrl} prefetch={false} className="workspace-icon"
          aria-label={reference ? '新建命盘' : '修改生辰'} title={reference ? '新建命盘' : '修改生辰'}>
          {reference ? <Plus size={17} /> : <Pencil size={17} />}
        </Link>
        <button type="button" className="workspace-icon" onClick={() => setSharing(true)}
          disabled={loading} title="分享命盘" aria-label="分享命盘"><Share2 size={17} /></button>
      </>} />
      {sharing && <ShareModal open mode="bazi" chart={chart} form={form} shareUrl={shareUrl} onClose={() => setSharing(false)} />}
      <section className="bazi-workbench" data-mobile-view={mobileView}>
        <div className="bazi-mobile-view-switch" role="tablist" aria-label="切换八字工作区视图">
          <button
            id="bazi-mobile-chart-tab"
            type="button"
            role="tab"
            aria-selected={mobileView === 'chart'}
            aria-controls="bazi-chart"
            tabIndex={mobileView === 'chart' ? 0 : -1}
            data-view="chart"
            data-active={mobileView === 'chart'}
            onClick={() => toggleMobileView('chart')}
            onKeyDown={event => handleMobileViewKeyDown(event, 'chart')}
          >
            命盘
          </button>
          <button
            id="bazi-mobile-reading-tab"
            type="button"
            role="tab"
            aria-selected={mobileView === 'reading'}
            aria-controls="bazi-mobile-reading-panel"
            tabIndex={mobileView === 'reading' ? 0 : -1}
            data-view="reading"
            data-active={mobileView === 'reading'}
            onClick={() => toggleMobileView('reading')}
            onKeyDown={event => handleMobileViewKeyDown(event, 'reading')}
          >
            解读
          </button>
        </div>
        <div className="bazi-main-panel" role="tabpanel" id="bazi-chart" aria-labelledby="bazi-mobile-chart-tab" ref={pane}>
          <header className="bazi-chart-head">
            <div>
              <h1>{form.name.trim() ? form.name + ' · ' : ''}四柱八字</h1>
              <p>{form.gender === 'male' ? '男' : '女'} · {form.year}.{form.month}.{form.day} · {formatBirthFormTime(form)}
                {location && ' · ' + location} · {chart.lunarText}</p>
            </div>
            <button type="button" ref={pickerButton} className="bazi-observe-toggle"
              aria-label={'调整岁运，当前 ' + time} title="调整岁运（北京时间）"
              onClick={() => setOpenPicker(value => !value)} aria-expanded={openPicker}>
              <CalendarDays size={16} /><span>岁运</span>{time}
            </button>
          </header>
          {reference && <ReferenceSourceCard reference={reference} />}
          {openPicker && <ObservationPicker key={time} current={current} loading={loading} update={update} onClose={closePicker} />}
          {badDate && <p role="alert" className="bazi-notice">链接中的观察时刻无效，目前按打开时的北京时间排盘。</p>}
          {chart.uncertaintyNotes.length > 0 && <details className="bazi-notice">
            <summary>{chart.uncertaintyNotes[0]}</summary>
            {chart.uncertaintyNotes.slice(1).map(note => <p key={note}>{note}</p>)}
          </details>}
          <div className="bazi-panel-top" data-pinned={pinned}>
            <div className="bazi-auxiliary-controls" role="group" aria-label="联看辅助柱">
              <span>{luck.auxiliaryPillars.length ? '联看' : '四柱 · 辅助柱待确认'}</span>
              {luck.auxiliaryPillars.map(pillar => (
                <label key={pillar.key} title={pillar.subLabel}>
                  <input type="checkbox" checked={visible.includes(pillar.key)} onChange={event => {
                    if (event.target.checked) reveal(pillar.key);
                    else setVisible(keys => keys.filter(key => key !== pillar.key));
                  }} />
                  {pillar.label}
                </label>
              ))}
              <button type="button" className="bazi-pin" title={pinned ? '取消固定四柱' : '固定四柱'}
                aria-pressed={pinned} aria-label="固定四柱" onClick={() => setPinned(!pinned)}>
                {pinned ? <PinOff size={15} /> : <Pin size={15} />}
              </button>
            </div>
            <BaziPillars pillars={displayPillars} unknownTime={chart.birthInfo.unknownTime} />
            <div className="bazi-context-row">
              {chart.pillars[1].isApproximate ? <span>胎元、命宫、身宫待月柱确认</span>
                : chart.birthInfo.unknownTime || chart.pillars[3].isApproximate ? <span>命宫、身宫待时辰确认</span> : <>
                <span>胎元 {chart.taiYuan}</span><span>命宫 {chart.mingGong}</span><span>身宫 {chart.shenGong}</span>
              </>}
              <span className="bazi-elements-legend" aria-label="五行色标">
                {chart.elements.map(item => <b key={item.name} data-element={item.name}>{item.name}</b>)}
              </span>
            </div>
            <nav className="bazi-module-nav" aria-label="八字内容导航">
              {MODULES.map(item =>
                <button key={item.id} type="button" aria-pressed={activeModule === item.id}
                  onClick={() => selectModule(item.id)}>{item.label}</button>)}
            </nav>
            {pending && <p className="bazi-update" role="status">正在排入 {dateText(pending)} {timeText(pending)}…</p>}
            {failed && <p className="bazi-notice" role="alert">
              {dateText(failed.target)} {timeText(failed.target)} 更新失败，仍显示原盘。
              <button type="button" onClick={() => update(failed.target, failed.column)}>重试</button>
            </p>}
          </div>
          <div className="bazi-module" aria-busy={loading}>
            {activeModule === 'bazi-dayun' && <BaziPeriods chart={chart} current={current} loading={loading} select={update} />}
            {activeModule === 'bazi-evidence' && <BaziElements chart={chart} />}
            {activeModule === 'bazi-relations' && <BaziRelations key={time} chart={chart} />}
            {activeModule === 'bazi-curve' && <BaziCurve chart={chart} loading={loading} onSelect={year => update(atYear(current, year), 'liunian')} />}
            {activeModule === 'bazi-cases' && <BaziSimilarCases chart={chart} form={form} />}
            {activeModule === 'bazi-study' && <BaziStudy chart={chart} activeInsight={activeInsight} onSelect={setActiveInsight}
              disabled={loading} onAsk={text => {
                toggleMobileView('reading');
                setAiDraft(prev => ({ id: prev.id + 1, text }));
              }} />}
          </div>
        </div>
        <div id="bazi-mobile-reading-panel" className="bazi-ai-wide" role="tabpanel" aria-labelledby="bazi-mobile-reading-tab">
          <BaziChatPanel chart={chart} draftPrompt={aiDraft.text} draftPromptId={aiDraft.id}
            blocked={loading ? '岁运更新中，请稍候。' : undefined} />
        </div>
      </section>
    </main>
  );
}
