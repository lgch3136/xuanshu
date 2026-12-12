'use client';
import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type {
  ZiweiChart,
  Palace,
  Star,
  ZiweiTransitLayer,
  ZiweiTransitPalace,
  ZiweiTransitScope,
} from '@/lib/ziwei/types';
import { BRANCHES, STEMS, ZIWEI_BRANCH_LAYOUT } from '@/lib/ziwei/constants';
import { applyZiweiTimeParams } from '@/lib/ziwei/share';
import PalaceCell from './PalaceCell';
import TimeNav, {
  type TimeView,
  type ZiweiReadingContext,
  ZIWEI_SCOPE_META,
  getYearStemIndex,
  buildSiHuaOverlay,
} from './TimeNav';
import {
  formatZiweiTargetDate,
  formatZiweiTargetTime,
  getDaXianIndexForTarget,
  getDaXianYearRange,
  getDefaultZiweiTargetMoment,
  MAX_LIUNIAN_YEAR,
  MIN_LIUNIAN_YEAR,
  normalizeZiweiTargetMoment,
  type ZiweiTargetMoment,
} from '@/lib/ziwei/time-navigation';

interface ChartBoardProps {
  chart: ZiweiChart;
  onReadSelection?: () => void;
  onReadingState?: (state: 'ready' | 'loading' | 'error') => void;
  onStarSelect?: (star: Star, palace: Palace) => void;
  onPalaceSelect?: (palace: Palace | null) => void;
  onSiHuaClick?: (starName: string, siHua: string, view: TimeView) => void;
  onTimeContextChange?: (context: ZiweiReadingContext) => void;
}

const BRANCH_GRID_POS = Object.fromEntries(
  ZIWEI_BRANCH_LAYOUT.map(({ branch, row, col }) => [branch, [row + 1, col + 1]]),
) as Record<number, [number, number]>;

// 在盘心边界上落点，避免横穿宫格中的星曜和四化。
const edge = [25, 37.5, 62.5, 75];
const BRANCH_SVG_POS = Object.fromEntries(
  ZIWEI_BRANCH_LAYOUT.map(({ branch, row, col }) => [branch, [edge[col], edge[row]]]),
) as Record<number, [number, number]>;

const SIHUA_ORDER: Record<string, number> = { 禄: 0, 权: 1, 科: 2, 忌: 3 };

function getSiHuaEntries(data: Record<string, string>) {
  return Object.entries(data)
    .map(([star, siHua]) => ({ star, siHua }))
    .sort((a, b) => (SIHUA_ORDER[a.siHua] ?? 9) - (SIHUA_ORDER[b.siHua] ?? 9))
    .slice(0, 4);
}

/** 三方四正：本宫 + 对宫 + 两个三合宫 */
function getSanFangSiZheng(branch: number): [number, number, number, number] {
  return [
    branch,
    (branch + 6) % 12,   // 对宫
    (branch + 4) % 12,   // 三合1
    (branch + 8) % 12,   // 三合2
  ];
}

const PALACE_ORDER = [5, 6, 7, 8, 9, 10, 11, 0, 1, 2, 3, 4];
type StarDensity = 'full' | 'compact';
const TRANSIT_SCOPE_ORDER: ZiweiTransitScope[] = ['daxian', 'liunian', 'liuyue', 'liuri', 'liushi'];

function isTransitScope(value: string | null | undefined): value is ZiweiTransitScope {
  return Boolean(value && TRANSIT_SCOPE_ORDER.includes(value as ZiweiTransitScope));
}

// 手动选限优先保留月日、时分；春节前后再按实际起止日夹取，不能越过细运支持范围。
function getTargetInDaXian(chart: ZiweiChart, index: number, current: ZiweiTargetMoment, annual: boolean) {
  const dx = chart.daXians[index];
  if (!dx) return null;
  if (getDaXianIndexForTarget(chart, annual ? current.year : current) === index) return current;
  const [first, last] = getDaXianYearRange(chart.lunarInfo.lunarYear, dx.startAge, dx.endAge);
  const year = Math.min(last, Math.max(first, current.year));
  const candidate = normalizeZiweiTargetMoment({ year }, current);
  if (annual && getDaXianIndexForTarget(chart, candidate.year) !== index) return null;
  if (!dx.startDate || !dx.endDate) return annual ? candidate : null;
  const date = formatZiweiTargetDate(candidate);
  const boundary = date < dx.startDate ? dx.startDate : date > dx.endDate ? dx.endDate : date;
  const [y, month, day] = boundary.split('-').map(Number);
  if (y < MIN_LIUNIAN_YEAR || y > MAX_LIUNIAN_YEAR) return null;
  return { ...current, year: y, month, day };
}

function getDaXianRequestKey(selectedDaXian: ZiweiChart['daXians'][number] | null) {
  return selectedDaXian
    ? `daxian:${selectedDaXian.startAge}-${selectedDaXian.endAge}`
    : '';
}

function getTransitRequestKey(
  scope: ZiweiTransitScope,
  selectedDaXian: ZiweiChart['daXians'][number] | null,
  target: ZiweiTargetMoment,
  exactLiunian = false,
) {
  if (scope === 'daxian') return getDaXianRequestKey(selectedDaXian);
  if (scope === 'liunian') {
    return exactLiunian
      ? `liunian:${formatZiweiTargetDate(target)}:${formatZiweiTargetTime(target)}`
      : `liunian:${target.year}`;
  }
  return `${scope}:${formatZiweiTargetDate(target)}:${formatZiweiTargetTime(target)}`;
}

function getRequiredScopes(view: TimeView, activeScope: ZiweiTransitScope): ZiweiTransitScope[] {
  if (view === 'mingpan') return [];
  if (view !== 'hecan') return [activeScope];
  return TRANSIT_SCOPE_ORDER.slice(0, TRANSIT_SCOPE_ORDER.indexOf(activeScope) + 1);
}

export default function ChartBoard({
  chart,
  onReadSelection,
  onReadingState,
  onStarSelect,
  onPalaceSelect,
  onSiHuaClick,
  onTimeContextChange,
}: ChartBoardProps) {
  const [selectedBranch, setSelectedBranch] = useState<number | null>(null);
  const [showConnections, setShowConnections] = useState(true);
  const [timeView, setTimeView] = useState<TimeView>('mingpan');
  const [activeScope, setActiveScope] = useState<ZiweiTransitScope>('liunian');
  const [targetMoment, setTargetMoment] = useState<ZiweiTargetMoment>(() => getDefaultZiweiTargetMoment());
  const [manualDaXianIndex, setManualDaXianIndex] = useState(chart.currentDaXianIndex);
  const [starDensity, setStarDensity] = useState<StarDensity>('compact');
  const [transitLayers, setTransitLayers] = useState<Record<string, ZiweiTransitLayer>>({});
  const [transitErrors, setTransitErrors] = useState<Record<string, string>>({});
  const [transitRetry, setTransitRetry] = useState(0);
  const [readyChart, setReadyChart] = useState<ZiweiChart | null>(null);
  const timeContextReady = readyChart === chart;
  const transitCacheRef = useRef(new Map<string, ZiweiTransitLayer>());

  useEffect(() => {
    const params = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search);
    const requestedView = params?.get('zv');
    const nextView: TimeView = isTransitScope(requestedView)
      || requestedView === 'hecan'
      ? requestedView
      : 'mingpan';
    const requestedScope = params?.get('zs');
    const nextScope = isTransitScope(nextView)
      ? nextView
      : isTransitScope(requestedScope)
      ? requestedScope
      : 'liunian';
    const fallbackMoment = getDefaultZiweiTargetMoment();
    const legacyMonth = nextScope === 'liuyue' && params?.has('zd') && !params.has('zh');
    const nextTargetMoment = normalizeZiweiTargetMoment({
      year: params?.get('zy'),
      month: params?.get('zm'),
      day: params?.get('zd'),
      hour: legacyMonth ? 12 : params?.get('zh'),
      minute: legacyMonth ? 0 : params?.get('zmi'),
    }, fallbackMoment);
    const requestedDaXianIndex = Number(params?.get('zdx') || NaN);
    const nextDaXianIndex = nextScope === 'daxian' && chart.daXians[requestedDaXianIndex]
      ? requestedDaXianIndex
      : getDaXianIndexForTarget(chart, nextTargetMoment);

    setSelectedBranch(null);
    setTimeView(nextView);
    setActiveScope(nextScope);
    setTargetMoment(nextScope === 'daxian'
      ? getTargetInDaXian(chart, nextDaXianIndex, nextTargetMoment, false) ?? nextTargetMoment
      : nextTargetMoment);
    setManualDaXianIndex(nextDaXianIndex);
    setTransitLayers({});
    setTransitErrors({});
    transitCacheRef.current.clear();
    setReadyChart(chart);
  }, [chart]);

  const palaceMap: Record<number, Palace> = {};
  chart.palaces.forEach(p => {
    // “当前大限”是排本命盘当天的标记；观察盘只标实际参与的限。
    palaceMap[p.branch] = timeView !== 'mingpan' && p.isCurrentDaXian ? { ...p, isCurrentDaXian: false } : p;
  });

  const annualView = activeScope === 'liunian' && timeView !== 'mingpan';
  const selectedDaXianIndex = activeScope === 'daxian'
    ? manualDaXianIndex
    : getDaXianIndexForTarget(chart, annualView ? targetMoment.year : targetMoment);
  const selectedDaXian = chart.daXians[selectedDaXianIndex] ?? null;
  const selectedDaXianIsCurrent = selectedDaXianIndex >= 0 && selectedDaXianIndex === chart.currentDaXianIndex;
  const exactLiunian = timeView === 'hecan'
    && TRANSIT_SCOPE_ORDER.indexOf(activeScope) > TRANSIT_SCOPE_ORDER.indexOf('liunian');
  const transitRequestKeys = Object.fromEntries(
    TRANSIT_SCOPE_ORDER.map(scope => [scope, getTransitRequestKey(scope, selectedDaXian, targetMoment, exactLiunian)]),
  ) as Record<ZiweiTransitScope, string>;
  const requiredTransitScopes = timeContextReady
    ? getRequiredScopes(timeView, activeScope).filter(scope => scope !== 'daxian' || selectedDaXian)
    : [];
  const requiredTransitKeys = requiredTransitScopes.map(scope => transitRequestKeys[scope]).filter(Boolean);
  const requiredTransitSignature = requiredTransitKeys.join('|');
  const transitByScope = Object.fromEntries(
    TRANSIT_SCOPE_ORDER.map(scope => [
      scope, requiredTransitScopes.includes(scope) ? transitLayers[transitRequestKeys[scope]] ?? null : null,
    ]),
  ) as Record<ZiweiTransitScope, ZiweiTransitLayer | null>;
  const activeDaXianTransit = transitByScope.daxian;
  const activeTransit = transitByScope[activeScope];
  const missingDaXian = timeView !== 'mingpan' && activeScope === 'daxian' && !selectedDaXian;
  const transitLoading = requiredTransitKeys.some(key => !transitLayers[key] && !transitErrors[key]);
  const transitError = requiredTransitKeys.map(key => transitErrors[key]).find(Boolean) ?? '';
  const readingBlocked = timeView !== 'mingpan' && (!activeTransit || transitLoading || !!transitError);
  const readingState = !timeContextReady || transitLoading ? 'loading' : readingBlocked ? 'error' : 'ready';
  useEffect(() => { onReadingState?.(readingState); }, [onReadingState, readingState]);
  const transitPalaceMaps = Object.fromEntries(
    TRANSIT_SCOPE_ORDER.map(scope => [
      scope,
      new Map<number, ZiweiTransitPalace>(
        transitByScope[scope]?.palaces.map(palace => [palace.branch, palace]) ?? [],
      ),
    ]),
  ) as Record<ZiweiTransitScope, Map<number, ZiweiTransitPalace>>;
  const transitPalaceMap = transitPalaceMaps[activeScope];
  const daxianPalaceMap = transitPalaceMaps.daxian;
  const liunianPalaceMap = transitPalaceMaps.liunian;

  const targetDateLabel = formatZiweiTargetDate(targetMoment);
  const targetTimeLabel = formatZiweiTargetTime(targetMoment);
  const daXianLabel = selectedDaXian ? `${selectedDaXian.startAge}–${selectedDaXian.endAge}岁大限` : '无对应大限';
  const activeScopeFallbackLabel = activeScope === 'daxian'
    ? daXianLabel
    : activeScope === 'liunian'
    ? `${targetMoment.year}年流年`
    : `${targetDateLabel} ${targetTimeLabel}${ZIWEI_SCOPE_META[activeScope].label}`;
  const activeLabel = activeTransit && (activeScope === 'liuyue' || activeScope === 'liuri')
    ? `${activeTransit.label} · ${targetTimeLabel}`
    : activeTransit?.label ?? activeScopeFallbackLabel;
  const timeContextLabel = timeView === 'mingpan'
    ? '本命盘'
    : timeView === 'hecan' && !missingDaXian
    ? `${activeScope === 'daxian' ? '' : `${daXianLabel} · `}${activeLabel}合参`
    : activeLabel;
  const includedDaXian = requiredTransitScopes.includes('daxian') ? selectedDaXian : null;

  useEffect(() => {
    if (!timeContextReady || typeof window === 'undefined') return;
    const context: ZiweiReadingContext = {
      view: timeView,
      activeScope,
      liunianYear: targetMoment.year,
      targetMonth: targetMoment.month,
      targetDay: targetMoment.day,
      targetHour: targetMoment.hour,
      targetMinute: targetMoment.minute,
      selectedDaXianIndex,
      daXianStartAge: includedDaXian?.startAge,
      daXianEndAge: includedDaXian?.endAge,
      label: timeContextLabel,
    };
    const params = new URLSearchParams(window.location.search);
    applyZiweiTimeParams(params, context);
    const query = params.toString();
    window.history.replaceState({}, '', query ? `${window.location.pathname}?${query}` : window.location.pathname);
    onTimeContextChange?.(context);
  }, [
    activeScope,
    onTimeContextChange,
    includedDaXian?.endAge,
    includedDaXian?.startAge,
    selectedDaXianIndex,
    timeContextLabel,
    timeContextReady,
    timeView,
    targetMoment.day,
    targetMoment.hour,
    targetMoment.minute,
    targetMoment.month,
    targetMoment.year,
  ]);

  useEffect(() => {
    if (!requiredTransitSignature || timeView === 'mingpan') {
      setTransitErrors({});
      return;
    }

    const controller = new AbortController();
    const requests: { key: string; payload: Record<string, unknown> }[] = [];
    requiredTransitScopes.forEach(scope => {
      const key = transitRequestKeys[scope];
      if (!key) return;
      if (scope === 'daxian') {
        if (!selectedDaXian) return;
        requests.push({
          key,
          payload: {
            ...chart.birthInfo,
            scope,
            startAge: selectedDaXian.startAge,
            endAge: selectedDaXian.endAge,
          },
        });
        return;
      }
      if (scope === 'liunian') {
        requests.push({
          key,
          payload: exactLiunian
            ? {
                ...chart.birthInfo,
                scope,
                targetYear: targetMoment.year,
                targetMonth: targetMoment.month,
                targetDay: targetMoment.day,
                targetHour: targetMoment.hour,
                targetMinute: targetMoment.minute,
              }
            : { ...chart.birthInfo, scope, targetYear: targetMoment.year },
        });
        return;
      }
      requests.push({ key, payload: {
        ...chart.birthInfo,
        scope,
        targetYear: targetMoment.year,
        targetMonth: targetMoment.month,
        targetDay: targetMoment.day,
        targetHour: targetMoment.hour,
        targetMinute: targetMoment.minute,
      } });
    });

    setTransitErrors(current => {
      const next = { ...current };
      requests.forEach(request => { delete next[request.key]; });
      return next;
    });

    const missingRequests = requests.filter(request => {
      const cached = transitCacheRef.current.get(request.key);
      if (!cached) return true;
      setTransitLayers(current => ({ ...current, [request.key]: cached }));
      return false;
    });

    if (missingRequests.length === 0) return;
    missingRequests.forEach(request => {
      fetch('/api/ziwei/transit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request.payload),
        signal: controller.signal,
      })
        .then(async response => {
          const data = await response.json();
          if (!response.ok) throw new Error(data.error ?? '限运盘暂时没有生成');
          return data as ZiweiTransitLayer;
        })
        .then(layer => {
          if (controller.signal.aborted) return;
          transitCacheRef.current.set(request.key, layer);
          setTransitLayers(current => ({ ...current, [request.key]: layer }));
        })
        .catch(error => {
          if (controller.signal.aborted) return;
          setTransitErrors(current => ({
            ...current,
            [request.key]: error instanceof Error ? error.message : '限运盘暂时没有生成',
          }));
        });
    });

    return () => controller.abort();
  }, [
    chart.birthInfo,
    requiredTransitSignature,
    selectedDaXian,
    targetMoment,
    timeView,
    transitRetry,
  ]);

  const handleDaXianChange = (index: number) => {
    if (!chart.daXians[index]) return;
    const target = getTargetInDaXian(chart, index, targetMoment, annualView);
    setManualDaXianIndex(index);
    setSelectedBranch(null);
    onPalaceSelect?.(null);
    if (target) {
      setTargetMoment(target);
    } else {
      // 大限本身可以超出流年支持范围，此时只展示选中的大限。
      setActiveScope('daxian');
      if (timeView !== 'hecan') setTimeView('daxian');
    }
  };

  const handleTargetMomentChange = (target: ZiweiTargetMoment) => {
    const nextTarget = normalizeZiweiTargetMoment(target, targetMoment);
    setTargetMoment(nextTarget);
    setSelectedBranch(null);
    onPalaceSelect?.(null);
  };

  const handleActiveScopeChange = (scope: ZiweiTransitScope) => {
    if (scope === 'daxian') setManualDaXianIndex(selectedDaXianIndex);
    setActiveScope(scope);
    setSelectedBranch(null);
    onPalaceSelect?.(null);
  };

  // 合参以当前聚焦层四化为主标记、大限四化为次标记；其他层在盘心保留。
  const daxianOverlayData: Record<string, string> = (() => {
    if (activeDaXianTransit) return activeDaXianTransit.siHua;
    if (requiredTransitScopes.includes('daxian') && selectedDaXian) {
      const dxPalace = chart.palaces.find(p => p.branch === selectedDaXian.palaceBranch);
      if (dxPalace) return buildSiHuaOverlay(dxPalace.stem);
    }
    return {};
  })();
  const activeOverlayData: Record<string, string> = activeScope === 'daxian'
    ? daxianOverlayData
    : activeTransit?.siHua ?? (activeScope === 'liunian'
      ? buildSiHuaOverlay(getYearStemIndex(targetMoment.year))
      : {});
  const overlayData = timeView === 'mingpan' ? {} : activeOverlayData;
  const overlayLabel = timeView === 'mingpan' ? undefined : ZIWEI_SCOPE_META[activeScope].marker;
  const secondaryOverlayData = timeView === 'hecan' && activeScope !== 'daxian' ? daxianOverlayData : {};

  const buildReadingPalace = (branch: number): Palace | null => {
    const natalPalace = palaceMap[branch];
    if (!natalPalace) return null;
    if (timeView === 'mingpan') return natalPalace;
    const transitPalace = transitPalaceMap.get(branch);
    if (readingBlocked || !transitPalace) return null;
    const daxianPalace = daxianPalaceMap.get(branch);
    const liunianPalace = liunianPalaceMap.get(branch);
    const borrowedBranch = natalPalace.borrowedFromBranch;
    return {
      ...natalPalace,
      name: transitPalace.name,
      originName: natalPalace.name,
      borrowedFromName: borrowedBranch === undefined ? undefined : transitPalaceMap.get(borrowedBranch)?.name,
      daxianName: daxianPalace?.name,
      liunianName: liunianPalace?.name,
      liuyueName: transitPalaceMaps.liuyue.get(branch)?.name,
      liuriName: transitPalaceMaps.liuri.get(branch)?.name,
      liushiName: transitPalaceMaps.liushi.get(branch)?.name,
      viewScope: timeView,
      transitLabel: requiredTransitScopes.map(scope => scope === activeScope ? activeLabel : transitByScope[scope]?.label).join(' · '),
      isMingGong: transitPalace.name === '命宫',
      stars: [...natalPalace.stars, ...(daxianPalace?.stars ?? []), ...(liunianPalace?.stars ?? [])],
      jiangqian12: liunianPalace?.jiangqian12 ?? natalPalace.jiangqian12,
      suiqian12: liunianPalace?.suiqian12 ?? natalPalace.suiqian12,
    };
  };

  const handleTimeViewChange = (nextView: TimeView) => {
    setTimeView(nextView);
    setSelectedBranch(null);
    onPalaceSelect?.(null);
  };

  const handlePalaceClick = (branch: number) => {
    if (readingBlocked) return;
    const isDeselecting = selectedBranch === branch;
    setSelectedBranch(prev => prev === branch ? null : branch);
    if (!isDeselecting) {
      const palace = buildReadingPalace(branch);
      if (palace) onPalaceSelect?.(palace);
    } else {
      onPalaceSelect?.(null);
    }
  };

  // 三方四正
  const sanFangBranches = selectedBranch !== null ? getSanFangSiZheng(selectedBranch) : null;
  const sanFangSet = sanFangBranches ? new Set(sanFangBranches) : null;
  const selectedReadingPalace = selectedBranch === null ? null : buildReadingPalace(selectedBranch);
  const selectedNatalPalace = selectedBranch === null ? null : palaceMap[selectedBranch] ?? null;
  const selectedMainStars = selectedNatalPalace?.stars
    .filter(star => star.type === 'major')
    .map(star => star.name) ?? [];
  const selectedStarText = selectedMainStars.length
    ? selectedMainStars.join('、')
    : selectedNatalPalace?.borrowedStars?.length
    ? `空宫，借${selectedNatalPalace.borrowedStars.join('、')}`
    : '空宫，对宫亦无主星';
  const relationItems = sanFangBranches?.map((branch, index) => ({
    branch,
    role: ['本宫', '对宫', '三合', '三合'][index],
    palace: buildReadingPalace(branch),
  })) ?? [];
  const natalSiHuaData = chart.palaces.reduce<Record<string, string>>((result, palace) => {
    palace.stars.forEach(star => {
      if (star.siHua && (!star.scope || star.scope === 'origin')) result[star.name] = star.siHua;
    });
    return result;
  }, {});
  const siHuaGroups = missingDaXian ? [] : timeView === 'hecan'
    ? [
        ...(activeScope === 'daxian' || !includedDaXian ? [] : [{ label: '限四化', tone: 'daxian', entries: getSiHuaEntries(daxianOverlayData) }]),
        { label: `${ZIWEI_SCOPE_META[activeScope].marker}四化`, tone: activeScope, entries: getSiHuaEntries(activeOverlayData) },
      ]
    : timeView !== 'mingpan'
    ? [{ label: `${ZIWEI_SCOPE_META[activeScope].marker}四化`, tone: activeScope, entries: getSiHuaEntries(activeOverlayData) }]
    : [{ label: '生年四化', tone: 'origin', entries: getSiHuaEntries(natalSiHuaData) }];

  const birth = chart.birthInfo;
  const selectedStars = selectedNatalPalace?.stars ?? [];
  const starGroups: [string, Star[]][] = [
    ['主星', selectedStars.filter(star => star.type === 'major')],
    ['辅煞', selectedStars.filter(star => star.type === 'lucky' || star.type === 'sha')],
    ['杂曜', selectedStars.filter(star => star.type === 'minor')],
    ['限曜', selectedBranch !== null ? daxianPalaceMap.get(selectedBranch)?.stars ?? [] : []],
    ['流曜', selectedBranch !== null ? liunianPalaceMap.get(selectedBranch)?.stars ?? [] : []],
  ];
  return (
    <div className="ziwei-board-shell w-full select-none" data-time-view={timeView} data-star-density={starDensity}>
      <div className="ziwei-rail">
        {/* 命盘标题 */}
        <div className="ziwei-board-heading mb-3">
          <div className="text-center">
            <h2>
              紫微{
                timeView === 'mingpan'
                  ? '命盘'
                  : timeView === 'hecan'
                  ? `合参至${ZIWEI_SCOPE_META[activeScope].label}`
                  : `${ZIWEI_SCOPE_META[activeScope].label}盘`
              }
            </h2>
            <p className="ziwei-birth-line">{birth.name && <strong>{birth.name} · </strong>}
              {birth.gender === 'male' ? '男' : '女'} · {birth.year}.{birth.month}.{birth.day} · {birth.unknownTime
                ? '时辰不详'
                : birth.sourceTimePrecision === 'shichen' || birth.clockHour == null
                ? BRANCHES[birth.hour % 12] + '时'
                : String(birth.clockHour).padStart(2, '0') + ':' + String(birth.clockMinute ?? 0).padStart(2, '0')}
            </p>
          </div>
          <div className="ziwei-star-density" role="group" aria-label="命盘显示方式">
            <button
              type="button"
              data-active={starDensity === 'compact'}
              aria-pressed={starDensity === 'compact'}
              title="适屏总览：主星、辅煞与四化，选宫核对完整星曜"
              onClick={() => setStarDensity('compact')}
            >
              适屏
            </button>
            <button
              type="button"
              data-active={starDensity === 'full'}
              aria-pressed={starDensity === 'full'}
              title="全星细看：显示杂曜与十二神，手机可横向查看"
              onClick={() => setStarDensity('full')}
            >
              全星
            </button>
          </div>
        </div>

        {/* 时间导航轴 */}
        <TimeNav
          chart={chart}
          view={timeView}
          activeScope={activeScope}
          targetMoment={targetMoment}
          selectedDaXianIndex={selectedDaXianIndex}
          overlayLayers={requiredTransitScopes.flatMap(scope => transitByScope[scope] ? [transitByScope[scope]] : []) as ZiweiTransitLayer[]}
          onViewChange={handleTimeViewChange}
          onScopeChange={handleActiveScopeChange}
          onTargetMomentChange={handleTargetMomentChange}
          onDaXianChange={handleDaXianChange}
        />

        {timeView !== 'mingpan' && (
          <div
            className="ziwei-transit-strip"
            data-state={transitError || missingDaXian ? 'error' : transitLoading ? 'loading' : 'ready'}
            role={transitError ? 'alert' : 'status'}
            aria-live="polite"
          >
            <span className="ziwei-transit-dot" aria-hidden="true" />
            <span>
              {missingDaXian
                ? '观察时刻无对应大限，请选择大限区间'
                : transitError
                ? transitError
                : transitLoading
                ? timeView === 'hecan'
                  ? `正在对齐本命与${requiredTransitScopes.map(scope => ZIWEI_SCOPE_META[scope].label).join('、')}十二宫…`
                  : `正在排${ZIWEI_SCOPE_META[activeScope].label}十二宫与四化…`
                : timeView === 'hecan' && activeTransit
                ? `${timeContextLabel} · ${requiredTransitScopes.length + 1}层宫位与四化已对齐`
                : activeTransit
                ? `${activeLabel} · 已展开十二宫${activeScope === 'daxian' || activeScope === 'liunian' ? '、动态曜' : ''}与四化`
                : '正在准备限运盘…'}
            </span>
            {transitError && (
              <button type="button" onClick={() => setTransitRetry(value => value + 1)}>重新生成</button>
            )}
          </div>
        )}

        <div className="ziwei-rail-info" data-selected={Boolean(selectedReadingPalace)}>
          {selectedReadingPalace && selectedNatalPalace ? <>
            <div className="ziwei-focus-title">
              <strong>{selectedReadingPalace.name} · {BRANCHES[selectedReadingPalace.branch]}位</strong>
              <button type="button" onClick={onReadSelection}>查看解读</button>
            </div>
            <label className="ziwei-connection-toggle">
              <input type="checkbox" checked={showConnections} onChange={event => setShowConnections(event.target.checked)} />
              三方四正连线
            </label>
            {starGroups.map(([label, stars]) => stars.length > 0 && <div key={label} className="ziwei-focus-row">
              <span>{label}</span>
              <div>{stars.map((star, index) =>
                <button key={star.name + index} type="button"
                  onClick={() => onStarSelect?.(star, selectedReadingPalace)}>
                  {star.name}{star.brightnessLabel && '·' + star.brightnessLabel}{star.siHua && '化' + star.siHua}
                </button>)}</div>
            </div>)}
            {requiredTransitScopes.map(scope => {
              const entries = getSiHuaEntries(transitByScope[scope]?.siHua ?? {})
                .filter(item => selectedStars.some(star => star.name === item.star));
              return entries.length > 0 && <div className="ziwei-focus-row" key={scope}>
                <span>{ZIWEI_SCOPE_META[scope].label}</span>
                <div>{entries.map(({ star, siHua }) => (
                  <button key={star} type="button" data-hua={siHua}
                    onClick={() => onSiHuaClick?.(star, siHua, scope)}>{star}化{siHua}</button>
                ))}</div>
              </div>;
            })}
          </> : <>
            <strong>生年四化</strong>
            <div className="ziwei-birth-hua">
              {getSiHuaEntries(natalSiHuaData).map(item =>
                <button key={item.siHua} type="button" data-hua={item.siHua} onClick={() => {
                  const palace = chart.palaces.find(itemPalace => itemPalace.stars.some(star => star.name === item.star));
                  if (!palace || readingBlocked) return;
                  setSelectedBranch(palace.branch);
                  onSiHuaClick?.(item.star, item.siHua, 'mingpan');
                }}>{item.star}化{item.siHua}</button>)}
            </div>
          </>}
        </div>
      </div>

      {/* 4x4 命盘网格（含 SVG 叠加层） */}
      <div
        className="ziwei-chart-scroll"
        data-star-density={starDensity}
        data-time-view={timeView}
        aria-busy={transitLoading}
      >
        <div
          className="ziwei-chart-square grid rounded-xl overflow-hidden relative"
          style={{
            width: '100%',
            aspectRatio: '1 / 1',
            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
            gridTemplateRows: 'repeat(4, minmax(0, 1fr))',
            gap: '1px',
          }}
        >
        {PALACE_ORDER.map(branch => {
          const [row, col] = BRANCH_GRID_POS[branch];
          const palace = palaceMap[branch];
          const transitPalace = transitPalaceMap.get(branch);
          const daxianPalace = daxianPalaceMap.get(branch);
          const liunianPalace = liunianPalaceMap.get(branch);
          const combinedLayers = timeView === 'hecan'
            ? [
                {
                  scope: 'origin' as const,
                  marker: '本',
                  palaceName: palace?.name ?? '—',
                  isMing: palace?.isMingGong,
                  isShen: palace?.isShenGong,
                },
                ...requiredTransitScopes.map(scope => {
                  const layerPalace = transitPalaceMaps[scope].get(branch);
                  return {
                    scope,
                    marker: ZIWEI_SCOPE_META[scope].marker,
                    palaceName: layerPalace?.name ?? '—',
                    isMing: layerPalace?.name === '命宫',
                  };
                }),
              ]
            : undefined;
          if (!palace) return null;
          return (
            <div
              key={branch}
              className="ziwei-palace-slot"
              style={{
                gridRow: row,
                gridColumn: col,
                minWidth: 0,
                minHeight: 0,
                overflow: 'hidden',
              }}
            >
              <PalaceCell
                palace={palace}
                onClick={() => handlePalaceClick(branch)}
                onStarClick={(star) => {
                  const readingPalace = buildReadingPalace(branch);
                  if (!readingPalace) return;
                  setSelectedBranch(branch);
                  onStarSelect?.(star, readingPalace);
                }}
                isSelected={selectedBranch === branch}
                isSanFang={!!(sanFangSet?.has(branch) && selectedBranch !== branch)}
                isSelectedDaXian={requiredTransitScopes.includes('daxian') && activeDaXianTransit?.palaceBranch === branch}
                isTransitMing={activeTransit?.palaceBranch === branch}
                transitPalace={transitPalace}
                transitScope={activeScope}
                combined={timeView === 'hecan'}
                secondaryTransitPalace={timeView === 'hecan' ? daxianPalace : undefined}
                yearlyTransitPalace={timeView === 'hecan' ? liunianPalace : undefined}
                combinedLayers={combinedLayers}
                compact={starDensity === 'compact'}
                overlayStarSiHua={Object.keys(overlayData).length > 0 ? overlayData : undefined}
                overlayLabel={overlayLabel}
                primaryOverlayScope={activeScope}
                secondaryOverlayStarSiHua={Object.keys(secondaryOverlayData).length > 0 ? secondaryOverlayData : undefined}
                secondaryOverlayLabel={timeView === 'hecan' ? '限' : undefined}
                onSiHuaClick={(starName, siHua, scope) => {
                  if (readingBlocked) return;
                  setSelectedBranch(branch);
                  onSiHuaClick?.(starName, siHua, scope ?? timeView);
                }}
              />
            </div>
          );
        })}

        {/* 盘心：基础事实、当前观察层，以及选宫后的三方四正导航。 */}
        <div
          data-testid="ziwei-chart-center"
          className="palace-center-tile"
          data-selected={Boolean(selectedReadingPalace)}
          data-uncertain={Boolean(chart.birthInfo.unknownTime)}
          style={{ gridRow: '2 / 4', gridColumn: '2 / 4' }}
        >
          <header className="ziwei-center-head">
            <div>
              <span>{selectedReadingPalace ? '三方四正' : '盘心'}</span>
              <strong>{selectedReadingPalace ? `${selectedReadingPalace.name} · ${BRANCHES[selectedReadingPalace.branch]}` : timeContextLabel}</strong>
            </div>
            {selectedReadingPalace && (
              <button
                type="button"
                aria-label="清除宫位选择"
                title="清除宫位选择"
                onClick={() => {
                  setSelectedBranch(null);
                  onPalaceSelect?.(null);
                }}
              >
                <X size={16} aria-hidden />
              </button>
            )}
          </header>

          {chart.birthInfo.unknownTime && (
            <p className="ziwei-center-uncertain">时辰待核，命身宫与运限均为暂排</p>
          )}

          {selectedReadingPalace && selectedNatalPalace ? (
            <div className="ziwei-center-selected">
              <div className="ziwei-center-palace-facts">
                <span>本宫主星</span>
                <strong>{selectedStarText}</strong>
                {timeView === 'hecan' ? (
                  <small>
                    本·{selectedReadingPalace.originName ?? selectedNatalPalace.name}
                    {requiredTransitScopes.map(scope => {
                      const name = scope === 'daxian'
                        ? selectedReadingPalace.daxianName
                        : scope === 'liunian'
                        ? selectedReadingPalace.liunianName
                        : scope === 'liuyue'
                        ? selectedReadingPalace.liuyueName
                        : scope === 'liuri'
                        ? selectedReadingPalace.liuriName
                        : selectedReadingPalace.liushiName;
                      return name ? `　${ZIWEI_SCOPE_META[scope].marker}·${name}` : '';
                    })}
                  </small>
                ) : selectedReadingPalace.originName && (
                  <small>本命落宫 · {selectedReadingPalace.originName}</small>
                )}
              </div>
              <div className="ziwei-center-relations" role="group" aria-label={`${selectedReadingPalace.name}三方四正`}>
                {relationItems.map(item => (
                  <button
                    key={`${item.role}-${item.branch}`}
                    type="button"
                    disabled={item.branch === selectedBranch}
                    aria-current={item.branch === selectedBranch ? 'true' : undefined}
                    onClick={() => handlePalaceClick(item.branch)}
                  >
                    <small>{item.role} · {BRANCHES[item.branch]}</small>
                    <strong>{item.palace?.name ?? '宫位'}</strong>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="ziwei-center-overview">
              <dl className="ziwei-center-facts">
                <div><dt>命主</dt><dd>{chart.soulMaster}</dd></div>
                <div><dt>身主</dt><dd>{chart.bodyMaster}</dd></div>
                <div><dt>命宫</dt><dd>{BRANCHES[chart.mingGongBranch]}</dd></div>
                <div><dt>身宫</dt><dd>{BRANCHES[chart.shenGongBranch]}</dd></div>
                <div><dt>五行局</dt><dd>{chart.wuxingJuName}</dd></div>
              </dl>

              {timeView === 'hecan' && (activeTransit || transitLoading) ? (
                <div className="ziwei-center-layer-grid" data-count={requiredTransitScopes.length}>
                  {requiredTransitScopes.map(scope => {
                    const layer = transitByScope[scope];
                    const detail = scope === 'daxian'
                      ? layer ? `${layer.startAge}–${layer.endAge}岁` : ''
                      : scope === 'liunian'
                      ? layer ? `虚岁${layer.nominalAge}` : ''
                      : scope === 'liushi'
                      ? layer?.timeLabel ?? ''
                      : layer?.solarDate ?? '';
                    return (
                      <div key={scope} data-scope={scope} data-active={scope === activeScope}>
                        <small>{ZIWEI_SCOPE_META[scope].label}</small>
                        <strong>{layer ? `${layer.heavenlyStem}${layer.earthlyBranch}` : '整理中'}</strong>
                        <span>{layer ? `命宫${BRANCHES[layer.palaceBranch]}${detail ? ` · ${detail}` : ''}` : '十二宫对齐中'}</span>
                      </div>
                    );
                  })}
                </div>
              ) : timeView !== 'mingpan' && (activeTransit || transitLoading) && (
                <div className="ziwei-center-layer-single">
                  <small>
                    {transitLoading
                      ? `${ZIWEI_SCOPE_META[activeScope].label}排布中`
                      : activeScope === 'daxian'
                      ? (selectedDaXianIsCurrent ? '当前大限' : '所选大限')
                      : ZIWEI_SCOPE_META[activeScope].label}
                  </small>
                  <strong>{activeTransit ? `${activeTransit.heavenlyStem}${activeTransit.earthlyBranch}` : '整理中'}</strong>
                  <span>
                    {activeTransit
                      ? `命宫${BRANCHES[activeTransit.palaceBranch]} · ${activeScope === 'daxian'
                        ? `${activeTransit.startAge}–${activeTransit.endAge}岁`
                        : activeScope === 'liunian'
                        ? `虚岁${activeTransit.nominalAge}`
                        : activeScope === 'liushi'
                        ? activeTransit.timeLabel
                        : activeTransit.solarDate}`
                      : '十二宫对齐中'}
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="ziwei-center-sihua">
            {siHuaGroups.map(group => (
              <div key={group.label} data-scope={group.tone}>
                <small>{group.label}</small>
                <span>
                  {group.entries.length
                    ? group.entries.map(item => <i key={`${item.star}-${item.siHua}`}>{item.siHua}·{item.star}</i>)
                    : <i>{transitLoading ? '整理中' : '暂无四化资料'}</i>}
                </span>
              </div>
            ))}
          </div>

          <footer className="ziwei-center-foot">
            {selectedReadingPalace ? <button type="button" onClick={onReadSelection}>查看所选解读</button>
              : <span>农历 {chart.lunarInfo.lunarYear}年{chart.lunarInfo.isLeapMonth ? '闰' : ''}{chart.lunarInfo.lunarMonth}月{chart.lunarInfo.lunarDay}日</span>}
            <small>{birth.unknownTime ? '暂排' : BRANCHES[birth.hour % 12] + '时'}</small>
          </footer>
        </div>

        {/* 三方四正连线位于盘心内容上方，保持不可交互。 */}
        {showConnections && sanFangBranches !== null && (
          <div
            data-testid="ziwei-sanfang-overlay"
            key={`sf-${selectedBranch}`}
            className="ziwei-connections pointer-events-none"
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 24,
            }}
          >
            <svg
              width="100%"
              height="100%"
              xmlns="http://www.w3.org/2000/svg"
              style={{ display: 'block' }}
            >
              {(() => {
                // 三角形（三方）+ 一条直线（对宫）
                const p0 = BRANCH_SVG_POS[sanFangBranches[0]]; // 本宫
                const p1 = BRANCH_SVG_POS[sanFangBranches[1]]; // 对宫
                const p2 = BRANCH_SVG_POS[sanFangBranches[2]]; // 三合1
                const p3 = BRANCH_SVG_POS[sanFangBranches[3]]; // 三合2
                const dash = "6,5";
                const underlay = "var(--chart-paper-raised)";
                const stroke = "var(--ac-dim)";
                const sw = "1.4";
                const drawLine = (key: string, from: [number, number], to: [number, number]) => (
                  <g key={key}>
                    <line
                      x1={`${from[0]}%`} y1={`${from[1]}%`}
                      x2={`${to[0]}%`} y2={`${to[1]}%`}
                      stroke={underlay} strokeWidth="2.2"
                      strokeOpacity="0.38" strokeLinecap="round"
                    />
                    <line
                      x1={`${from[0]}%`} y1={`${from[1]}%`}
                      x2={`${to[0]}%`} y2={`${to[1]}%`}
                      stroke={stroke} strokeWidth={sw}
                      strokeOpacity="0.61" strokeDasharray={dash} strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
                );
                return (
                  <>
                    {/* 对宫直线：本宫 ↔ 对宫（穿过中心） */}
                    {drawLine('opposite', p0, p1)}
                    {/* 三合三角形：本宫 → 三合1 → 三合2 → 本宫 */}
                    {drawLine('triad-a', p0, p2)}
                    {drawLine('triad-b', p2, p3)}
                    {drawLine('triad-c', p3, p0)}
                    {/* 四宫内沿标记点 */}
                    {[p0, p1, p2, p3].map((p, i) => (
                      <circle
                        key={i}
                        cx={`${p[0]}%`} cy={`${p[1]}%`}
                        r="3"
                        fill={i === 0 ? 'var(--seal)' : 'var(--ac)'}
                        stroke={underlay}
                        strokeWidth="2"
                      />
                    ))}
                  </>
                );
              })()}
            </svg>
          </div>
        )}
        </div>
      </div>

    </div>
  );
}
