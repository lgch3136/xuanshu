'use client';
import type {
  Palace,
  Star,
  ZiweiTransitPalace,
  ZiweiTransitScope,
} from '@/lib/ziwei/types';
import { STEMS, BRANCHES } from '@/lib/ziwei/constants';
import clsx from 'clsx';

interface PalaceCellProps {
  palace: Palace;
  onClick?: () => void;
  onStarClick?: (star: Star) => void;
  isSelected?: boolean;
  isSanFang?: boolean;
  /** TimeNav 当前选中的大限所落宫位 */
  isSelectedDaXian?: boolean;
  /** 当前限运层的命宫 */
  isTransitMing?: boolean;
  /** 该地支位置在当前大限或流年里的宫名、辅助星曜与十二神 */
  transitPalace?: ZiweiTransitPalace;
  transitScope?: ZiweiTransitScope;
  /** 本命、大限、流年同格合参 */
  combined?: boolean;
  /** 合参中的大限宫层；主 transitPalace 保留给流年宫层 */
  secondaryTransitPalace?: ZiweiTransitPalace;
  /** 合参中的流年宫层，用于保留流年动态曜与十二神。 */
  yearlyTransitPalace?: ZiweiTransitPalace;
  /** 合参时按当前精度显示的宫位层级。 */
  combinedLayers?: Array<{
    scope: 'origin' | ZiweiTransitScope;
    marker: string;
    palaceName: string;
    isMing?: boolean;
    isShen?: boolean;
  }>;
  /** 适屏以主辅星为主，窄格余星可在选宫后展开。 */
  compact?: boolean;
  /** 叠加四化：星名 → 四化类型（'禄'/'权'/'科'/'忌'） */
  overlayStarSiHua?: Record<string, string>;
  /** 叠加标签：'年'（流年）或 '限'（大限） */
  overlayLabel?: string;
  primaryOverlayScope?: ZiweiTransitScope;
  /** 合参中的第二层四化（大限） */
  secondaryOverlayStarSiHua?: Record<string, string>;
  secondaryOverlayLabel?: string;
  /** 点击叠加四化 badge 回调 */
  onSiHuaClick?: (starName: string, siHua: string, scope?: ZiweiTransitScope) => void;
}

const SIHUA_STYLES: Record<string, string> = {
  '禄': 'text-teal-500 bg-teal-500/10 border-teal-500/25',
  '权': 'text-sky-500 bg-sky-500/10 border-sky-500/25',
  '科': 'text-cyan-500 bg-cyan-500/10 border-cyan-500/25',
  '忌': 'text-rose-500 bg-rose-500/10 border-rose-500/25',
};

const SiHuaBadge = ({
  siHua,
  overlay,
  label,
  onClick,
}: {
  siHua: string;
  overlay?: boolean;
  label?: string;
  onClick?: (e: React.MouseEvent) => void;
}) => {
  return (
    <span
      data-hua={siHua}
      className={clsx(
        'sihua-badge inline-flex items-center text-[8px] px-1 rounded-full border leading-none py-px font-bold ml-1 flex-shrink-0',
        SIHUA_STYLES[siHua],
        overlay && 'border-dashed opacity-80',
        onClick && 'cursor-pointer hover:opacity-100',
      )}
      onClick={onClick}
    >
      {overlay && label && <span className="mr-px opacity-70">{label}</span>}
      {siHua}
    </span>
  );
};

export default function PalaceCell({
  palace, onClick, onStarClick, isSelected, isSanFang,
  isSelectedDaXian, isTransitMing, transitPalace, transitScope,
  combined = false, secondaryTransitPalace, compact = false,
  yearlyTransitPalace, combinedLayers,
  overlayStarSiHua, overlayLabel, secondaryOverlayStarSiHua,
  primaryOverlayScope, secondaryOverlayLabel, onSiHuaClick,
}: PalaceCellProps) {
  const { branch, stem, name, stars, daXianAge, isCurrentDaXian, isMingGong, isShenGong } = palace;
  const ganzhi = `${STEMS[stem]}${BRANCHES[branch]}`;
  const displayName = transitPalace?.name ?? name;
  const transitLayerLabel = transitScope === 'daxian'
    ? '大限'
    : transitScope === 'liunian'
    ? '流年'
    : transitScope === 'liuyue'
    ? '流月'
    : transitScope === 'liuri'
    ? '流日'
    : transitScope === 'liushi'
    ? '流时'
    : '';

  const majorStars = stars.filter(s => s.type === 'major');
  const luckyStars = stars.filter(s => s.type === 'lucky');
  const shaStars = stars.filter(s => s.type === 'sha');
  const minorStars = stars.filter(s => s.type === 'minor');
  const columns = [
    ...(majorStars.length ? majorStars : [null]),
    ...luckyStars, ...shaStars, ...(compact ? [] : minorStars),
  ];
  const hasTransitLayer = Boolean(transitPalace);
  const cycleTransitPalace = combined ? yearlyTransitPalace : transitPalace;
  const hasLiunianCycles = Boolean(cycleTransitPalace) && (combined || transitScope === 'liunian');
  const cycleStars = [
    { label: '本命长生十二神', marker: hasTransitLayer ? '本长' : '长', value: palace.changsheng12 },
    { label: '本命博士十二神', marker: hasTransitLayer ? '本博' : '博', value: palace.boshi12 },
    {
      label: hasLiunianCycles ? '流年将前十二神' : '本命将前十二神',
      marker: hasLiunianCycles ? '年将' : hasTransitLayer ? '本将' : '将',
      value: hasLiunianCycles ? cycleTransitPalace?.jiangqian12 : palace.jiangqian12,
    },
    {
      label: hasLiunianCycles ? '流年岁前十二神' : '本命岁前十二神',
      marker: hasLiunianCycles ? '年岁' : hasTransitLayer ? '本岁' : '岁',
      value: hasLiunianCycles ? cycleTransitPalace?.suiqian12 : palace.suiqian12,
    },
  ].filter(item => item.value);
  const transitStars = transitPalace?.stars ?? [];
  const isCurrentDaXianOnly = !combined && !transitPalace && isCurrentDaXian && !isSelectedDaXian;
  const cellShadows: string[] = [];

  const renderTransitStarGroup = (
    layer: ZiweiTransitPalace | undefined,
    scope: ZiweiTransitScope,
  ) => {
    if (!layer || layer.stars.length === 0) return null;
    const isDaXian = scope === 'daxian';
    const layerLabel = isDaXian ? '运曜' : '流曜';
    const layerDescription = isDaXian
      ? '大限运曜：按所选大限干支另排魁、钺、昌、曲、禄、羊、陀、马、鸾、喜；不等同于十四主星或大限四化'
      : '流年动态曜：按所选流年干支另排十曜并加年解；与流年四化、将前十二神和岁前十二神分层';

    return (
      <div
        className="palace-transit-stars"
        data-scope={scope}
        data-density={layer.stars.length >= 6 ? 'dense' : 'normal'}
        title={layerDescription}
        aria-label={layerDescription}
      >
        <small>{layerLabel}</small>
        <div>
          {layer.stars.map((star, index) => (
            <button
              key={`${scope}-${star.name}-${index}`}
              type="button"
              data-star-type={star.type}
              title={`${star.name}｜${isDaXian ? '大限运曜' : '流年动态曜'}，按当前所选${isDaXian ? '大限' : '流年'}干支安置`}
              onClick={event => {
                event.stopPropagation();
                onStarClick?.(star);
              }}
            >
              <span>{star.name}</span>
            </button>
          ))}
        </div>
      </div>
    );
  };

  const renderNatalStarColumn = (star: Star) => {
    const overlaySiHua = overlayStarSiHua?.[star.name];
    const secondaryOverlaySiHua = secondaryOverlayStarSiHua?.[star.name];
    const typeClass = star.type === 'major'
      ? 'palace-major-star'
      : star.type === 'lucky'
      ? 'palace-star-lucky'
      : star.type === 'sha'
      ? 'palace-star-sha'
      : 'palace-star-minor';

    return (
      <button
        key={star.name}
        type="button"
        className="palace-star-column"
        data-star-type={star.type}
        title={`${star.type === 'major' ? '主星' : star.type === 'lucky' ? '辅曜' : star.type === 'sha' ? '煞曜' : '杂曜'}：${star.name}`}
        aria-label={`${star.name}${star.brightnessLabel ? `，${star.brightnessLabel}` : ''}${star.siHua ? `，化${star.siHua}` : ''}`}
        onClick={event => {
          event.stopPropagation();
          onStarClick?.(star);
        }}
      >
        <span
          className={`palace-star-column-name ${typeClass}`}
          data-brightness={star.brightness ?? 'normal'}
        >
          {star.name}
        </span>
        <span className="palace-star-column-marks">
          {star.brightnessLabel && (
            <small className="palace-brightness" title="庙旺得利平陷">
              {star.brightnessLabel}
            </small>
          )}
          {star.siHua && <SiHuaBadge siHua={star.siHua} />}
          {secondaryOverlaySiHua && (
            <SiHuaBadge
              siHua={secondaryOverlaySiHua}
              overlay
              label={secondaryOverlayLabel}
              onClick={event => {
                event.stopPropagation();
                onSiHuaClick?.(star.name, secondaryOverlaySiHua, 'daxian');
              }}
            />
          )}
          {overlaySiHua && (
            <SiHuaBadge
              siHua={overlaySiHua}
              overlay
              label={overlayLabel}
              onClick={event => {
                event.stopPropagation();
                onSiHuaClick?.(star.name, overlaySiHua, primaryOverlayScope ?? transitScope);
              }}
            />
          )}
        </span>
      </button>
    );
  };

  if (isSelectedDaXian) {
    cellShadows.push('inset 3px 0 0 rgba(46,102,95,0.66)');
  } else if (isCurrentDaXianOnly) {
    cellShadows.push('inset 2px 0 0 rgba(46,102,95,0.28)');
  }
  if (isSelected) {
    cellShadows.push('inset 0 0 0 1.5px rgba(46,102,95,0.72)');
  } else if (isSanFang) {
    cellShadows.push('inset 0 0 0 1px rgba(46,102,95,0.38)');
  } else if (isSelectedDaXian) {
    cellShadows.push('inset 0 0 0 1px rgba(46,102,95,0.34)');
  }

  return (
    <div
      onClick={onClick}
      data-selected={Boolean(isSelected)}
      data-related={Boolean(isSanFang)}
      className="palace-cell relative flex flex-col p-1.5 cursor-pointer transition-all duration-200 h-full"
      style={{
        width: '100%',
        height: '100%',
        minHeight: 0,
        overflow: 'hidden',
        background: isSelected
          ? 'rgba(46,102,95,0.13)'
          : isTransitMing
          ? 'rgba(46,102,95,0.11)'
          : isSelectedDaXian
          ? 'rgba(46,102,95,0.10)'
          : isSanFang
          ? 'rgba(46,102,95,0.07)'
          : isCurrentDaXianOnly
          ? 'rgba(46,102,95,0.045)'
          : isMingGong
          ? 'rgba(66,114,104,0.06)'
          : 'var(--chart-paper)',
        boxShadow: cellShadows.length > 0 ? cellShadows.join(', ') : 'none',
      }}
    >
      <button type="button" className="palace-target" title={displayName + ' · ' + ganzhi}
        aria-pressed={Boolean(isSelected)}
        aria-label={combined
          ? (combinedLayers ?? []).map(layer => layer.marker + layer.palaceName).join('，') + '，' + ganzhi
          : displayName + '，落在本命' + name + '，' + ganzhi + (isSelectedDaXian ? '，所选大限命宫' : isTransitMing ? '，当前限运命宫' : isCurrentDaXian ? '，当前大限' : '')}
      />
      {/* 本命盘显示该宫大限年龄；限运盘改为显示盘层，避免两套年龄混淆。 */}
      {!combined && !transitPalace && daXianAge && (
        <div className={clsx(
          'palace-ages absolute top-1 right-1 text-[10px] font-mono tabular-nums',
        )}
          style={{ color: isSelectedDaXian || isCurrentDaXian ? 'var(--t-accent)' : 'var(--t-faint)' }}
        >
          {daXianAge[0]}–{daXianAge[1]}
        </div>
      )}
      {!combined && transitPalace && (
        <span className="palace-transit-scope" data-scope={transitScope}>
          {transitLayerLabel}{compact && transitStars.length > 0 ? `·${transitStars.length}${transitScope === 'daxian' ? '运曜' : '流曜'}` : ''}
        </span>
      )}

      {combined ? (
        <div className="palace-combined-names" data-count={combinedLayers?.length}>
          {(combinedLayers ?? []).map(layer => (
            <span key={layer.scope} data-scope={layer.scope} data-ming={layer.isMing || undefined}>
              <small>{layer.marker}</small><b>{layer.palaceName}</b>
              {layer.isMing && <i>命</i>}
              {layer.isShen && <i>身</i>}
            </span>
          ))}
        </div>
      ) : (
        <div className="palace-cell-name flex items-center gap-1 mb-0.5 pr-8">
          <span
            className="palace-name-label text-[11px] font-medium tracking-wide"
            data-tone={isTransitMing || (!transitPalace && isMingGong) ? 'ming' : !transitPalace && isShenGong ? 'shen' : 'normal'}
          >
            {displayName}
          </span>
          {(isTransitMing || (!transitPalace && isMingGong)) && (
            <span className="text-[7px] text-teal-600/80 border border-teal-500/30 px-0.5 rounded leading-tight">命</span>
          )}
          {!transitPalace && isShenGong && (
            <span className="text-[7px] text-sky-500/80 border border-sky-500/30 px-0.5 rounded leading-tight">身</span>
          )}
        </div>
      )}

      {/* 干支 */}
      <div className="palace-origin-line" data-transit={Boolean(transitPalace)}>
        <span>{ganzhi}</span>
        {!combined && transitPalace && <small>本命·{name}{isMingGong ? ' 命' : ''}{isShenGong ? ' 身' : ''}</small>}
      </div>

      {/* 本命星曜按主星、辅曜、煞曜、杂曜从左到右纵向排列。 */}
      <div className="palace-star-columns" data-columns={columns.length} aria-label={name + '本命星曜'}>
        {columns.map(star => star ? renderNatalStarColumn(star) : <span key="empty" className="palace-empty-major">空宫</span>)}
        {compact && [3, 4, 5, 6, 8].map(max => columns.length > max && (
          <span aria-hidden="true" className="palace-more" key={max} data-limit={max}>+{columns.length - max}</span>
        ))}
      </div>

      {/* 仅保留大限与流年动态曜；月、日、时以宫位轮转和四化呈现。 */}
      {combined && renderTransitStarGroup(secondaryTransitPalace, 'daxian')}
      {combined
        ? renderTransitStarGroup(yearlyTransitPalace, 'liunian')
        : renderTransitStarGroup(transitPalace, transitScope ?? 'liunian')}

      {/* 长生、博士、将前、岁前十二神 */}
      {!compact && cycleStars.length > 0 && (
        <div className="palace-cycle-row">
          {cycleStars.map(item => (
            <span key={item.label} title={item.label}>
              <small>{item.marker}</small>
              {item.value}
            </span>
          ))}
        </div>
      )}

    </div>
  );
}
