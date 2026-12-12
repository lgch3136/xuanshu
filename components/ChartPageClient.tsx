'use client';

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { FileDown, Pencil, Plus, Share2 } from 'lucide-react';
import WorkspaceHeader from './WorkspaceHeader';
import BirthForm, { type BirthFormState } from '@/components/BirthForm';
import ChartBoard from '@/components/ChartBoard';
import InsightPanel, { type SelectedStarContext } from '@/components/InsightPanel';
import PatternsCard from '@/components/PatternsCard';
import ReferenceSourceCard from '@/components/ReferenceSourceCard';
import ShareModal from '@/components/ShareModal';
import {
  canonicalizeFamousReference,
  famousReferenceToBirthInfo,
  getFamousReference,
  type FamousReference,
} from '@/lib/references';
import type { ZiweiChart, Palace } from '@/lib/ziwei/types';
import type { TimeView, ZiweiReadingContext } from '@/components/TimeNav';
import { applyZiweiTimeParams, formatBirthFormTime, formToSearchParams, searchParamsToForm, formToBirthInfo } from '@/lib/ziwei/share';
import { useHistory } from '@/lib/ziwei/history';
import { isCompleteBirthForm } from '@/lib/shared/birth-form-validation';

interface SelectedSiHua {
  starName: string;
  siHua: string;
  view: TimeView;
}

type ReadingFocus =
  | { kind: 'palace'; value: Palace }
  | { kind: 'star'; value: SelectedStarContext }
  | { kind: 'sihua'; value: SelectedSiHua };

interface Reading {
  context: ZiweiReadingContext | null;
  status: 'loading' | 'ready' | 'error';
  focus: ReadingFocus | null;
}

const EMPTY_READING: Reading = { context: null, status: 'loading', focus: null };

// 与 InsightPanel 的 scopeKey 一致。图层到齐时文案会更新，不应清掉同一盘的选中项。
function sameReadingScope(a: ZiweiReadingContext | null, b: ZiweiReadingContext | null) {
  if (!a || !b || a.view !== b.view) return false;
  return a.view === 'mingpan' || (
    a.activeScope === b.activeScope && a.selectedDaXianIndex === b.selectedDaXianIndex
    && a.liunianYear === b.liunianYear && a.targetMonth === b.targetMonth && a.targetDay === b.targetDay
    && a.targetHour === b.targetHour && a.targetMinute === b.targetMinute
  );
}

const EMPTY_FORM: BirthFormState = {
  name: '',
  year: '',
  month: '',
  day: '',
  clockHour: '',
  clockMinute: '',
  timePrecision: 'clock',
  unknownTime: false,
  province: '',
  city: '',
  longitude: 120,
  gender: 'male',
};

type EntryMode = 'ziwei' | 'bazi';
type MobileView = 'chart' | 'reading';

interface ChartPageProps {
  searchParams?: Record<string, string | string[] | undefined>;
}

function getSingleParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function toUrlSearchParams(params: Record<string, string | string[] | undefined> | undefined) {
  const next = new URLSearchParams();
  if (!params) return next;
  for (const [key, value] of Object.entries(params)) {
    const single = getSingleParam(value);
    if (single != null) next.set(key, single);
  }
  return next;
}

function baziPathFromForm(form: BirthFormState) {
  return `/bazi?${formToSearchParams(form).toString()}`;
}

function referencePath(pathname: '/chart' | '/bazi', reference: FamousReference) {
  return `${pathname}?ref=${encodeURIComponent(reference.id)}&revision=${reference.revision}`;
}

function referenceToForm(reference: FamousReference): BirthFormState {
  const canonical = canonicalizeFamousReference(reference);
  return {
    name: reference.name,
    year: String(canonical.sourceLocal.year),
    month: String(canonical.sourceLocal.month),
    day: String(canonical.sourceLocal.day),
    clockHour: canonical.sourceLocal.hour === undefined ? '' : String(canonical.sourceLocal.hour),
    clockMinute: canonical.sourceLocal.minute === undefined ? '' : String(canonical.sourceLocal.minute),
    timePrecision: reference.birth.precision === 'rounded' ? 'shichen' : 'clock',
    unknownTime: canonical.unknownTime,
    province: '',
    city: reference.birth.place.label,
    longitude: reference.birth.place.longitude,
    gender: reference.gender,
  };
}

function isReferenceForm(reference: FamousReference, form: BirthFormState) {
  const original = referenceToForm(reference);
  return (Object.keys(original) as Array<keyof BirthFormState>)
    .every(key => original[key] === form[key]);
}

function chartParams(form: BirthFormState | null, reference: FamousReference | null) {
  if (reference) return new URLSearchParams({ ref: reference.id, revision: String(reference.revision) });
  return form?.year ? formToSearchParams(form) : new URLSearchParams();
}

function editorPath(form: BirthFormState | null, reference: FamousReference | null, mode: EntryMode) {
  const params = chartParams(form, reference);
  if (mode === 'bazi') params.set('view', 'bazi');
  if (reference || form?.year) params.set('intent', 'edit');
  const query = params.toString();
  return query ? `/chart?${query}` : '/chart';
}

function resolveEntry(params: URLSearchParams) {
  const mode: EntryMode = params.get('view') === 'bazi' ? 'bazi' : 'ziwei';
  const id = params.get('ref');
  const revision = params.get('revision');
  let reference: FamousReference | null = null;
  let form: BirthFormState | null = null;
  if (id !== null) {
    // 命例链接不能在版本失效时静默改用同一链接中的普通生辰。
    if (id && (revision === null || /^\d+$/.test(revision))) {
      reference = getFamousReference(id, revision === null ? undefined : Number(revision)) ?? null;
    }
    if (reference) {
      try {
        form = referenceToForm(reference);
      } catch {
        reference = null;
      }
    }
  } else {
    const data = searchParamsToForm(params);
    if (data) form = { ...EMPTY_FORM, ...data };
  }
  const autoStart = params.get('intent') !== 'edit' && (!!reference || isCompleteBirthForm(form));
  return { mode, reference, form, autoStart, invalidReference: id !== null && !reference };
}

export default function ChartPage({ searchParams }: ChartPageProps) {
  // 同一路由打开另一张盘时重置整个会话；盘内 replaceState 不改变服务端传入的入口参数。
  const params = toUrlSearchParams(searchParams);
  return <ChartEntry key={params.toString()} params={params} />;
}

function ChartEntry({ params }: { params: URLSearchParams }) {
  const [entry] = useState(() => resolveEntry(params));
  const generation = useRef<AbortController | null>(null);
  const [reading, setReading] = useState<Reading>(EMPTY_READING);
  const [chart, setChart] = useState<ZiweiChart | null>(null);
  const [loading, setLoading] = useState<'entry' | 'form' | null>(entry.autoStart ? 'entry' : null);
  const [error, setError] = useState(entry.invalidReference
    ? '这条名人命例不存在，或链接对应的资料版本已经更新。'
    : '');
  const [draftForm, setDraftForm] = useState<BirthFormState | null>(entry.form);
  const [savedForm, setSavedForm] = useState<BirthFormState | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [entryMode, setEntryMode] = useState<EntryMode>(entry.mode);
  const [mobileView, setMobileView] = useState<MobileView>('chart');
  const [activeReference, setActiveReference] = useState<FamousReference | null>(entry.reference);

  const { history, save: saveHistory, remove: removeHistory } = useHistory();
  const { context: ziweiReadingContext, focus } = reading;
  const selectedPalace = focus?.kind === 'palace' ? focus.value : null;
  const selectedStar = focus?.kind === 'star' ? focus.value : null;
  const selectedSiHua = focus?.kind === 'sihua' ? focus.value : null;

  const handleContextChange = useCallback((context: ZiweiReadingContext) => {
    setReading(current => ({
      ...current, context, focus: sameReadingScope(current.context, context) ? current.focus : null,
    }));
  }, []);

  const handleReadingState = useCallback((status: Reading['status']) => {
    setReading(current => current.status === status ? current : {
      ...current, status, focus: status === 'ready' ? current.focus : null,
    });
  }, []);

  const selectFocus = (next: ReadingFocus | null) => {
    if (!ziweiReadingContext || reading.status !== 'ready') return;
    setReading(current => {
      // 即便切走再回到同一时刻，也不接受上一次盘面的点击回调。
      if (current.status !== 'ready' || current.context !== ziweiReadingContext) return current;
      return { ...current, focus: next };
    });
  };

  const cancelGeneration = () => {
    const controller = generation.current;
    generation.current = null;
    controller?.abort();
  };

  useEffect(() => {
    if (entry.autoStart && entry.form) void handleSubmit(entry.form, entry.reference, 'entry');
    return cancelGeneration;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const commitForm = (form: BirthFormState, reference: FamousReference | null) => {
    setActiveReference(reference);
    setDraftForm(form);
    setSavedForm(form);
    if (!reference) saveHistory(form);
    const params = chartParams(form, reference);
    const currentParams = new URLSearchParams(window.location.search);
    for (const key of ['zv', 'zs', 'zy', 'zm', 'zd', 'zh', 'zmi', 'zdx']) {
      const value = currentParams.get(key);
      if (value) params.set(key, value);
    }
    window.history.replaceState({}, '', `/chart?${params.toString()}`);
  };

  const handleSubmit = async (sourceForm: BirthFormState, reference: FamousReference | null, from: 'entry' | 'form' = 'form') => {
    cancelGeneration();
    if (entryMode === 'bazi') {
      const href = reference ? referencePath('/bazi', reference) : baziPathFromForm(sourceForm);
      if (from === 'entry') window.location.replace(href);
      else window.location.href = href;
      return;
    }
    const controller = new AbortController();
    generation.current = controller;
    setLoading(from);
    setError('');
    try {
      const info = reference ? famousReferenceToBirthInfo(reference) : formToBirthInfo(sourceForm);
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(info),
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      const data = await res.json();
      if (controller.signal.aborted) return;
      if (!res.ok) throw new Error(data?.error || '命盘生成失败');
      if (!data?.birthInfo || !data.lunarInfo || !Array.isArray(data.palaces) || data.palaces.length !== 12
        || !Array.isArray(data.daXians)) throw new Error('命盘数据不完整，请重新排盘。');
      setReading(EMPTY_READING);
      setChart(data);
      setMobileView('chart');
      commitForm(sourceForm, reference);
    } catch (e: unknown) {
      if (!controller.signal.aborted) setError(e instanceof Error && !(e instanceof SyntaxError || e instanceof TypeError)
        ? e.message : '暂时无法生成命盘，请检查连接后重试。');
    } finally {
      if (generation.current === controller) {
        generation.current = null;
        setLoading(null);
      }
    }
  };

  const handleFormSave = (form: BirthFormState) => {
    setDraftForm(form);
    if (activeReference && !isReferenceForm(activeReference, form)) {
      setActiveReference(null);
    }
  };

  const handleLoadHistory = (form: BirthFormState) => {
    setActiveReference(null);
    setDraftForm(form);
    setFormKey(key => key + 1);
    const params = formToSearchParams(form);
    if (entryMode === 'bazi' && typeof window !== 'undefined') {
      window.location.href = `/bazi?${params.toString()}`;
      return;
    }
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', `/chart?${params.toString()}`);
    }
    void handleSubmit(form, null);
  };

  const returnToForm = () => {
    cancelGeneration();
    setLoading(null);
    setChart(null);
    setError('');
    setReading(EMPTY_READING);
    setShareModalOpen(false);
    setMobileView('chart');
    setFormKey(key => key + 1);
  };

  const handleReset = () => {
    returnToForm();
    setDraftForm(null);
    setSavedForm(null);
    setActiveReference(null);
    if (typeof window !== 'undefined') window.history.replaceState({}, '', editorPath(null, null, entryMode));
  };

  const handleEditBirth = () => {
    returnToForm();
    setDraftForm(savedForm);
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', editorPath(savedForm, activeReference, entryMode));
    }
  };

  const handleEntryModeChange = (nextMode: EntryMode) => {
    if (nextMode === entryMode) return;
    cancelGeneration();
    setLoading(null);
    setError('');
    setEntryMode(nextMode);
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', editorPath(draftForm ?? savedForm, activeReference, nextMode));
    }
  };

  const switchMobileView = (view: MobileView) => {
    setMobileView(view);
    document.getElementById(`chart-mobile-${view}-tab`)?.focus({ preventScroll: true });
    if (view === 'reading') window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleMobileViewKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    currentView: MobileView,
  ) => {
    let nextView: MobileView | null = null;
    if (['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'].includes(event.key)) {
      nextView = currentView === 'chart' ? 'reading' : 'chart';
    } else if (event.key === 'Home') {
      nextView = 'chart';
    } else if (event.key === 'End') {
      nextView = 'reading';
    }
    if (!nextView) return;

    event.preventDefault();
    switchMobileView(nextView);
  };

  const openMobileReading = () => {
    if (window.matchMedia('(max-width: 1100px)').matches) {
      switchMobileView('reading');
    } else {
      document.querySelector<HTMLTextAreaElement>('.chart-insight-pane textarea')?.focus({ preventScroll: true });
    }
  };

  const shareUrl = savedForm
    ? (() => {
        const params = chartParams(savedForm, activeReference);
        applyZiweiTimeParams(params, ziweiReadingContext);
        return `${typeof window !== 'undefined' ? window.location.origin : ''}/chart?${params.toString()}`;
      })()
    : '';
  const baziUrl = activeReference
    ? referencePath('/bazi', activeReference)
    : savedForm && isCompleteBirthForm(savedForm) ? baziPathFromForm(savedForm) : '';
  const entryCopy = entryMode === 'bazi'
    ? {
        kicker: '玄枢 · 生辰资料',
        title: '八字排盘',
        desc: '公历出生日期 · 北京时间',
        submit: '排八字四柱',
        loading: '八字入口整理中…',
      }
    : {
        kicker: '玄枢 · 生辰资料',
        title: '紫微排盘',
        desc: '公历出生日期 · 北京时间',
        submit: '生成紫微命盘',
        loading: '紫微起盘中…',
      };

  return (
    <main className="chart-shell">
      <WorkspaceHeader
        active={entryMode}
        ziweiHref={activeReference ? referencePath('/chart', activeReference) : savedForm ? `/chart?${formToSearchParams(savedForm)}` : '/chart'}
        baziHref={baziUrl || '/chart?view=bazi'}
        actions={chart ? <>
          {!activeReference && <button type="button" className="workspace-icon" onClick={handleReset} title="新建命盘" aria-label="新建命盘"><Plus size={17} /></button>}
          <button type="button" className="workspace-icon" onClick={activeReference ? handleReset : handleEditBirth} title={activeReference ? '新建命盘' : '修改生辰'} aria-label={activeReference ? '新建命盘' : '修改生辰'}>{activeReference ? <Plus size={17} /> : <Pencil size={17} />}</button>
          <button type="button" className="workspace-icon" onClick={() => setShareModalOpen(true)} title="分享命盘" aria-label="分享命盘"><Share2 size={17} /></button>
          <button type="button" className="workspace-icon" onClick={() => window.print()} title="打印或保存 PDF" aria-label="打印或保存 PDF"><FileDown size={17} /></button>
        </> : undefined}
      />

      {loading === 'entry' ? (
        <div className="chart-page-root state-page" aria-busy="true">
          <section className="state-panel state-loading" role="status" aria-live="polite">
            <span>玄枢 · {entryCopy.title}</span>
            <h1>{entryCopy.loading}</h1>
            <div className="state-loading-line" aria-hidden="true" />
          </section>
        </div>
      ) : !chart ? (
        <section className="chart-form-stage">
          <div className="chart-form-copy">
            <span>{entryCopy.kicker}</span>
            <h1>{entryCopy.title}</h1>
            <p>{entryCopy.desc}</p>
            <div className="chart-entry-switch" aria-label="选择看盘方式">
              <button
                type="button"
                data-active={entryMode === 'ziwei'}
                aria-pressed={entryMode === 'ziwei'}
                onClick={() => handleEntryModeChange('ziwei')}
              >
                紫微命盘
              </button>
              <button
                type="button"
                data-active={entryMode === 'bazi'}
                aria-pressed={entryMode === 'bazi'}
                onClick={() => handleEntryModeChange('bazi')}
              >
                八字四柱
              </button>
            </div>
          </div>

          <div className="chart-form-card">
            <BirthForm
              key={formKey}
              onSubmit={(_info, currentForm) => handleSubmit(currentForm,
                activeReference && isReferenceForm(activeReference, currentForm) ? activeReference : null)}
              loading={loading === 'form'}
              initialData={draftForm ?? savedForm ?? undefined}
              onFormSave={handleFormSave}
              submitLabel={entryCopy.submit}
              loadingLabel={entryCopy.loading}
              timeBasisLabel={activeReference ? '出生地民用时间' : '北京时间'}
              standardMeridian={activeReference?.birth.recordedUtcOffsetMinutes === undefined
                ? 120
                : activeReference.birth.recordedUtcOffsetMinutes / 4}
            />

            {baziUrl && entryMode === 'ziwei' && (
              <div className="chart-route-actions">
                <span>这份生辰也可以直接用于八字四柱。</span>
                <Link href={baziUrl} prefetch={false}>转到八字盘面</Link>
              </div>
            )}

            {error && (
              <div className="chart-error" role="alert">
                <span>{error}</span>
                {(entry.invalidReference || activeReference) && <Link href="/references">返回名人命例库</Link>}
              </div>
            )}

            {history.length > 0 && (
              <div className="chart-history">
                <div className="chart-history-title">历史命盘</div>
                {history.map(entry => (
                  <div key={entry.id} className="chart-history-row">
                    <button className="chart-history-load" type="button" onClick={() => handleLoadHistory(entry.form)}>
                      <span>{entry.label}</span>
                    </button>
                    <button
                      className="chart-history-remove"
                      type="button"
                      onClick={() => removeHistory(entry.id)}
                      aria-label={`删除历史命盘：${entry.label}`}
                      title="删除历史命盘"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      ) : (
        <section className="chart-page-root" data-mobile-view={mobileView}>
          <div className="chart-mobile-view-switch" role="tablist" aria-label="切换紫微工作区视图">
            <button
              id="chart-mobile-chart-tab"
              type="button"
              role="tab"
              aria-selected={mobileView === 'chart'}
              aria-controls="chart-mobile-chart-panel"
              tabIndex={mobileView === 'chart' ? 0 : -1}
              data-view="chart"
              data-active={mobileView === 'chart'}
              onClick={() => switchMobileView('chart')}
              onKeyDown={event => handleMobileViewKeyDown(event, 'chart')}
            >
              命盘
            </button>
            <button
              id="chart-mobile-reading-tab"
              type="button"
              role="tab"
              aria-selected={mobileView === 'reading'}
              aria-controls="chart-mobile-reading-panel"
              tabIndex={mobileView === 'reading' ? 0 : -1}
              data-view="reading"
              data-active={mobileView === 'reading'}
              onClick={() => switchMobileView('reading')}
              onKeyDown={event => handleMobileViewKeyDown(event, 'reading')}
            >
              解读{selectedStar ? ' · ' + selectedStar.star.name : selectedSiHua ? ' · ' + selectedSiHua.starName + '化' + selectedSiHua.siHua : selectedPalace ? ' · ' + selectedPalace.name : ''}
            </button>
          </div>

          <div className="chart-workspace" data-mobile-view={mobileView}>
            <div
              id="chart-mobile-chart-panel"
              className="chart-workspace-left"
              role="tabpanel"
              aria-labelledby="chart-mobile-chart-tab"
              data-mobile-panel="chart"
              data-mobile-active={mobileView === 'chart'}
            >
              <ChartBoard
                chart={chart}
                onTimeContextChange={handleContextChange}
                onReadingState={handleReadingState}
                onReadSelection={openMobileReading}
                onPalaceSelect={palace => selectFocus(palace ? { kind: 'palace', value: palace } : null)}
                onStarSelect={(star, palace) => selectFocus({ kind: 'star', value: { star, palace } })}
                onSiHuaClick={(starName, siHua, view) => selectFocus({ kind: 'sihua', value: { starName, siHua, view } })}
              />
            </div>

            <aside
              id="chart-mobile-reading-panel"
              className="chart-workspace-right"
              role="tabpanel"
              aria-labelledby="chart-mobile-reading-tab"
              data-mobile-panel="reading"
              data-mobile-active={mobileView === 'reading'}
            >
              <div className="chart-side-summary">
                {activeReference && <ReferenceSourceCard reference={activeReference} />}
                <PatternsCard chart={chart} />
              </div>

              <div className="chart-insight-pane">
                <InsightPanel
                  chart={chart}
                  readingContext={ziweiReadingContext}
                  readingState={ziweiReadingContext ? reading.status : 'loading'}
                  selectedPalace={selectedPalace}
                  selectedSiHua={selectedSiHua}
                  selectedStar={selectedStar}
                />
              </div>
            </aside>
          </div>
        </section>
      )}

      {savedForm && (
        <ShareModal
          open={shareModalOpen}
          onClose={() => setShareModalOpen(false)}
          shareUrl={shareUrl}
          chart={chart}
          birth={{
            year: savedForm.year,
            month: savedForm.month,
            day: savedForm.day,
            hour: savedForm.clockHour,
            minute: savedForm.clockMinute,
            unknownTime: savedForm.unknownTime,
            timeLabel: savedForm.timePrecision === 'shichen' ? formatBirthFormTime(savedForm) : undefined,
            gender: savedForm.gender,
            city: savedForm.city || undefined,
          }}
        />
      )}
    </main>
  );
}
