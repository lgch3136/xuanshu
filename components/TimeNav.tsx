'use client';

import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { STEMS } from '@/lib/ziwei/constants';
import { buildStarSiHuaMap as buildSiHuaOverlay, getYearStemIndex } from '@/lib/ziwei/sihua';
import type {
  ZiweiChart,
  ZiweiTransitLayer,
  ZiweiTransitScope,
} from '@/lib/ziwei/types';
import {
  formatZiweiTargetDate,
  formatZiweiTargetTime,
  getZiweiBirthMoment,
  MAX_LIUNIAN_YEAR,
  MIN_LIUNIAN_YEAR,
  normalizeLiunianYear,
  normalizeZiweiTargetMoment,
  type ZiweiTargetMoment,
} from '@/lib/ziwei/time-navigation';

export type TimeView = 'mingpan' | ZiweiTransitScope | 'hecan';

export const ZIWEI_SCOPE_META: Record<ZiweiTransitScope, { label: string; marker: string }> = {
  daxian: { label: '大限', marker: '限' },
  liunian: { label: '流年', marker: '年' },
  liuyue: { label: '流月', marker: '月' },
  liuri: { label: '流日', marker: '日' },
  liushi: { label: '流时', marker: '时' },
};

export interface ZiweiReadingContext {
  view: TimeView;
  activeScope: ZiweiTransitScope;
  liunianYear: number;
  targetMonth: number;
  targetDay: number;
  targetHour: number;
  targetMinute: number;
  selectedDaXianIndex: number;
  daXianStartAge?: number;
  daXianEndAge?: number;
  label: string;
}

interface TimeNavProps {
  chart: ZiweiChart;
  view: TimeView;
  activeScope: ZiweiTransitScope;
  targetMoment: ZiweiTargetMoment;
  selectedDaXianIndex: number;
  overlayLayers?: ZiweiTransitLayer[];
  onViewChange: (view: TimeView) => void;
  onScopeChange: (scope: ZiweiTransitScope) => void;
  onTargetMomentChange: (target: ZiweiTargetMoment) => void;
  onDaXianChange: (index: number) => void;
}

export { buildSiHuaOverlay, getYearStemIndex };

const scopes = Object.keys(ZIWEI_SCOPE_META) as ZiweiTransitScope[];

export default function TimeNav({
  chart,
  view,
  activeScope,
  targetMoment,
  selectedDaXianIndex,
  overlayLayers = [],
  onViewChange,
  onScopeChange,
  onTargetMomentChange,
  onDaXianChange,
}: TimeNavProps) {
  const selectedDx = chart.daXians[selectedDaXianIndex];
  const birthMoment = getZiweiBirthMoment(chart.birthInfo);
  const firstYear = Math.max(MIN_LIUNIAN_YEAR, chart.birthInfo.year);
  const birthDate = formatZiweiTargetDate(birthMoment);
  const firstDate = birthMoment.year < MIN_LIUNIAN_YEAR ? `${MIN_LIUNIAN_YEAR}-01-01` : birthDate;
  const nominalAge = overlayLayers.find(layer => layer.scope === 'liunian')?.nominalAge;
  const mismatchedAge = view === 'hecan' && activeScope !== 'daxian' && nominalAge !== undefined
    && (!selectedDx || nominalAge < selectedDx.startAge || nominalAge > selectedDx.endAge);
  const [yearDraft, setYearDraft] = useState(String(targetMoment.year));

  useEffect(() => {
    setYearDraft(String(targetMoment.year));
  }, [targetMoment.year]);

  const commitYear = (value = yearDraft, force = false) => {
    if (!/^\d{4}$/.test(value)) {
      setYearDraft(String(targetMoment.year));
      return;
    }
    const year = Math.max(firstYear, normalizeLiunianYear(value));
    setYearDraft(String(year));
    if (!force && year === targetMoment.year) return;
    if (view === 'mingpan') changeScope('liunian');
    onTargetMomentChange(normalizeZiweiTargetMoment({ ...targetMoment, year }, targetMoment));
  };

  const changeScope = (scope: ZiweiTransitScope) => {
    onScopeChange(scope);
    if (view !== 'hecan') onViewChange(scope);
  };

  const changeDate = (value: string) => {
    const [year, month, day] = value.split('-').map(Number);
    if (![year, month, day].every(Number.isInteger)) return;
    onTargetMomentChange(normalizeZiweiTargetMoment({ ...targetMoment, year, month, day }, targetMoment));
  };

  const changeTime = (value: string) => {
    const [hour, minute] = value.split(':').map(Number);
    if (![hour, minute].every(Number.isInteger)) return;
    onTargetMomentChange(normalizeZiweiTargetMoment({ ...targetMoment, hour, minute }, targetMoment));
  };

  const getDaXianOverlay = () => {
    const loaded = overlayLayers.find(layer => layer.scope === 'daxian');
    if (loaded) {
      return { key: 'daxian', label: '大限', stemName: loaded.heavenlyStem, overlay: loaded.siHua };
    }
    if (!selectedDx) return null;
    const dxPalace = chart.palaces.find(palace => palace.branch === selectedDx.palaceBranch);
    if (!dxPalace) return null;
    return {
      key: 'daxian',
      label: '大限',
      stemName: STEMS[dxPalace.stem],
      overlay: buildSiHuaOverlay(dxPalace.stem),
    };
  };

  const getScopeOverlay = (scope: ZiweiTransitScope) => {
    if (scope === 'daxian') return getDaXianOverlay();
    const loaded = overlayLayers.find(layer => layer.scope === scope);
    if (loaded) {
      return {
        key: scope,
        label: ZIWEI_SCOPE_META[scope].label,
        stemName: loaded.heavenlyStem,
        overlay: loaded.siHua,
      };
    }
    // 细运的流年由具体日期定位，春节前不能用公历年份推算。
    if (scope !== 'liunian' || activeScope !== 'liunian') return null;
    const stemIndex = getYearStemIndex(targetMoment.year);
    return {
      key: scope,
      label: '流年',
      stemName: STEMS[stemIndex],
      overlay: buildSiHuaOverlay(stemIndex),
    };
  };

  const visibleScopes = view === 'mingpan'
    ? []
    : view === 'hecan'
    ? scopes.slice(0, scopes.indexOf(activeScope) + 1)
    : [activeScope];
  const overlayInfos = visibleScopes.map(getScopeOverlay);

  return (
    <div className="ziwei-time-control mb-3">
      <div className="ziwei-time-toolbar">
        <div className="ziwei-time-view-switch" role="group" aria-label="选择命盘阅读方式">
          <button
            type="button"
            data-active={view === 'mingpan'}
            aria-pressed={view === 'mingpan'}
            onClick={() => onViewChange('mingpan')}
          >
            <span>本命</span>
          </button>
          <button
            type="button"
            data-active={view !== 'mingpan' && view !== 'hecan'}
            aria-pressed={view !== 'mingpan' && view !== 'hecan'}
            onClick={() => onViewChange(activeScope)}
          >
            <span>单盘</span>
          </button>
          <button
            type="button"
            data-active={view === 'hecan'}
            aria-pressed={view === 'hecan'}
            onClick={() => onViewChange('hecan')}
          >
            <span>合参</span>
          </button>
        </div>

        <div className="ziwei-time-scope-switch" role="group" aria-label="选择行运层级">
          {scopes.map(scope => (
            <button
              key={scope}
              type="button"
              data-active={activeScope === scope && view !== 'mingpan'}
              aria-pressed={activeScope === scope && view !== 'mingpan'}
              onClick={() => changeScope(scope)}
            >
              {ZIWEI_SCOPE_META[scope].label}
            </button>
          ))}
        </div>

        <div className="ziwei-time-targets">
          <label className="ziwei-daxian-field">
            <span>大限</span>
            <select
              aria-label="选择大限"
              value={selectedDx ? selectedDaXianIndex : -1}
              title={selectedDx?.startDate && selectedDx.endDate ? `${selectedDx.startDate} 至 ${selectedDx.endDate}` : undefined}
              onChange={event => {
                if (view === 'mingpan') changeScope('daxian');
                onDaXianChange(Number(event.target.value));
              }}
            >
              {!selectedDx && <option value={-1} disabled>无对应大限</option>}
              {chart.daXians.map((daXian, index) => (
                <option key={`${daXian.startAge}-${daXian.palaceBranch}`} value={index}>
                  {daXian.startAge}–{daXian.endAge}岁 · {daXian.palaceName}
                </option>
              ))}
            </select>
          </label>

          {view === 'mingpan' || activeScope === 'liunian' ? (
            <div className="ziwei-year-field">
              <span>流年</span>
              <div className="ziwei-year-stepper">
                <button type="button" aria-label="上一流年" title="上一流年" disabled={targetMoment.year <= firstYear} onClick={() => commitYear(String(targetMoment.year - 1))}><ChevronLeft size={18} aria-hidden /></button>
                <input
                  type="number"
                  min={firstYear}
                  max={MAX_LIUNIAN_YEAR}
                  inputMode="numeric"
                  aria-label="流年年份"
                  value={yearDraft}
                  onChange={event => {
                    const value = event.target.value.replace(/\D/g, '').slice(0, 4);
                    setYearDraft(value);
                    if (value.length === 4) commitYear(value, true);
                  }}
                  onBlur={() => commitYear()}
                  onKeyDown={event => {
                    if (event.key === 'Enter') {
                      if (view === 'mingpan' && yearDraft === String(targetMoment.year)) changeScope('liunian');
                      event.currentTarget.blur();
                    }
                  }}
                />
                <button type="button" aria-label="下一流年" title="下一流年" disabled={targetMoment.year >= MAX_LIUNIAN_YEAR} onClick={() => commitYear(String(targetMoment.year + 1))}><ChevronRight size={18} aria-hidden /></button>
              </div>
            </div>
          ) : activeScope !== 'daxian' ? (
            <>
              <label className="ziwei-date-field">
                <span>观察日期</span>
                <input
                  type="date" aria-label="观察日期"
                  min={firstDate}
                  max={`${MAX_LIUNIAN_YEAR}-12-31`}
                  value={formatZiweiTargetDate(targetMoment)}
                  onChange={event => changeDate(event.target.value)}
                />
              </label>
              {(activeScope === 'liuyue' || activeScope === 'liuri' || activeScope === 'liushi') && (
                <label className="ziwei-time-field">
                  <span>北京时间</span>
                  <input
                    type="time" aria-label="观察时间"
                    step="60"
                    min={formatZiweiTargetDate(targetMoment) === birthDate ? formatZiweiTargetTime(birthMoment) : undefined}
                    value={formatZiweiTargetTime(targetMoment)}
                    onChange={event => changeTime(event.target.value)}
                  />
                </label>
              )}
            </>
          ) : (
            <div className="ziwei-target-summary">
              <span>阶段</span>
              <strong>{selectedDx ? `${selectedDx.startAge}–${selectedDx.endAge}岁` : '未生成'}</strong>
            </div>
          )}
        </div>
      </div>

      {mismatchedAge && (
        <div className="ziwei-time-sihua-row" role="status">
          观察时刻虚岁{nominalAge}，{selectedDx ? '与所选大限不符' : '不在十二大限内'}。
        </div>
      )}
      {overlayInfos.some(Boolean) && <details className="ziwei-layer-details" key={view + activeScope}>
        <summary>各层四化 · {overlayInfos.filter(Boolean).length} 层</summary>
        {overlayInfos.map(overlayInfo => overlayInfo && (
        <div
          key={overlayInfo.key}
          className="ziwei-time-sihua-row"
          data-scope={overlayInfo.key}
        >
          <span>{overlayInfo.label} · {overlayInfo.stemName}干四化：</span>
          {(['禄', '权', '科', '忌'] as const).map(siHua => {
            const starName = Object.keys(overlayInfo.overlay).find(key => overlayInfo.overlay[key] === siHua);
            if (!starName) return null;
            return <strong key={siHua} data-sihua={siHua}>{starName}化{siHua}</strong>;
          })}
        </div>
        ))}
      </details>}
    </div>
  );
}
