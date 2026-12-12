import { useState } from 'react';
import Link from 'next/link';
import { getFamousReference } from '@/lib/references';
import { baziCertainty } from '@/lib/bazi/certainty';
import { formToSearchParams } from '@/lib/ziwei/share';
import type { BirthFormState } from './BirthForm';
import type { BaziChart, BaziLuckCurvePoint, BaziLuckCurveDomain, ElementBalance } from '@/lib/bazi/types';

const ELEMENT_HINT: Record<string, string> = {
  木: '生长、规划、学习',
  火: '表达、热情、看见',
  土: '承载、稳定、边界',
  金: '规则、判断、效率',
  水: '流动、观察、智慧',
};
const BAZI_CURVE_TABS: { id: BaziLuckCurveDomain; label: string; helper: string }[] = [
  { id: 'overall', label: '总览', helper: '比较五行与十神主题显著度，不表示运势高低' },
  { id: 'career', label: '事业', helper: '比较官杀、印星与输出主题，不预测事业结果' },
  { id: 'wealth', label: '财务', helper: '比较财星、食伤与资源主题，不预测收益' },
  { id: 'relationship', label: '关系', helper: '比较关系星、日支与合冲牵动主题' },
  { id: 'health', label: '身心节律', helper: '只比较节律关注主题，不代表健康好坏' },
];

function ElementBar({ item }: { item: ElementBalance }) {
  return (
    <div className="bazi-element-row" data-element={item.name}>
      <div>
        <strong>{item.name}</strong>
        <span>{ELEMENT_HINT[item.name]}</span>
      </div>
      <div className="bazi-element-meter" aria-label={`${item.name} ${item.percent}%`}>
        <i style={{ width: `${item.percent}%` }} data-tone={item.tone} />
      </div>
      <em>{item.percent}%</em>
    </div>
  );
}

function ElementBasisNote({ chart }: { chart: BaziChart }) {
  const estimated = chart.elementBasis === 'three-pillars-estimate';
  return (
    <p className="bazi-element-basis" data-estimated={estimated}>
      {estimated
        ? '三柱估算：时辰不详时，五行百分比只按年、月、日计算；暂排时柱不参与评分。'
        : '四柱综合：五行百分比已纳入年、月、日、时四柱。'}
    </p>
  );
}

export function BaziSimilarCases({ chart, form }: { chart: BaziChart; form: BirthFormState }) {
  const matches = (chart.similarCases ?? [])
    .map(match => ({ match, reference: getFamousReference(match.referenceId, match.referenceRevision) }))
    .filter(item => item.reference);

  const searchParams = chart.birthInfo.referenceId
    ? new URLSearchParams({ ref: chart.birthInfo.referenceId, revision: String(chart.birthInfo.referenceRevision ?? 1) })
    : formToSearchParams(form);
  searchParams.delete('n');
  searchParams.set('match', 'overall');
  const searchHref = `/references?${searchParams.toString()}`;
  const hasCloseMatch = matches.some(({ match }) => match.level !== 'limited');
  const levelLabel = { high: '结构较近', moderate: '可作对照', limited: '接近有限' } as const;

  return (
    <section className="bazi-similar-cases" aria-labelledby="bazi-similar-cases-title">
      <div className="bazi-similar-head">
        <div>
          <strong id="bazi-similar-cases-title">命例结构对照</strong>
        </div>
        <Link href={searchHref} prefetch={false}>检索全部命例</Link>
      </div>
      <p className="bazi-similar-intro">
        {!matches.length ? '暂时没有可对照的命例。' : hasCloseMatch
          ? '按柱位、月令本气、十神与五行分布排序，仅用于比较盘面结构，不代表人生经历或结果相同。'
          : '当前库中没有足够接近的命例；下面是库内最近项，只适合核对局部结构。'}
      </p>
      <div className="bazi-similar-grid">
        {matches.map(({ match, reference }) => reference && (
          <article key={`${match.referenceId}-${match.referenceRevision}`}>
            <header>
              <div>
                <strong>{reference.name}</strong>
                <span>{reference.description}</span>
              </div>
              <em>{levelLabel[match.level]} · {match.scope === 'four-pillars' ? '四柱可比' : '三柱暂比'}</em>
            </header>
            <p>{reference.birth.localDate} · {reference.birth.place.label}</p>
            <div className="bazi-similar-reasons">
              {match.reasons.map(reason => <span key={reason}>{reason}</span>)}
            </div>
            {match.differences.length > 0 && <p>不同处：{match.differences.slice(0, 2).join('；')}</p>}
            {match.warning && <small>{match.warning}</small>}
            <Link href={`/bazi?ref=${encodeURIComponent(reference.id)}&revision=${reference.revision}`}>查看对照盘</Link>
          </article>
        ))}
      </div>
    </section>
  );
}

export function BaziElements({ chart }: { chart: BaziChart }) {
  const { dayPending, monthPending } = baziCertainty(chart);
  const same = chart.elements.find(item => item.name === chart.dayMaster.element);
  if (dayPending || monthPending) {
    const command = chart.structureEvidence.monthCommand;
    return <div className="bazi-evidence">
      <div className="bazi-daymaster">
        <strong>{dayPending ? '日主待确认' : chart.dayMaster.stem + chart.dayMaster.element + '日主'} · {monthPending ? '月令待确认' : command.branch + '月'}</strong>
        {dayPending && <p>出生时段跨过换日点，日主可能不同，十神和通根需要重新核对。</p>}
        {monthPending && <p>出生时段跨过交节时刻，确认在交节前还是交节后，才能确定月令。</p>}
        {!monthPending && <p>月支为{command.branch}，本气为{command.mainStem}。</p>}
      </div>
      <div className="bazi-elements">
        <div className="bazi-side-title"><span>五行分布 · 暂排</span></div>
        {chart.elements.map(item => <ElementBar key={item.name} item={item} />)}
        <ElementBasisNote chart={chart} />
      </div>
      <div className="bazi-strength-card">
        <div className="bazi-side-title"><span>旺衰与喜忌</span></div>
        <p>分布只对应当前暂排方案。出生时间确认前，不据此判断旺衰或补偏。</p>
      </div>
    </div>;
  }
  return <div className="bazi-evidence">
    <div className="bazi-daymaster">
      <strong>{chart.dayMaster.stem} · {chart.dayMaster.yinYang}{chart.dayMaster.element}日主</strong>
      <p>{chart.dayMaster.description}</p>
    </div>
    <div className="bazi-evidence-card">
      <div className="bazi-side-title">
        <span>月令与根气</span>
        <strong>{chart.structureEvidence.monthCommand.season} · {chart.structureEvidence.monthCommand.branch}月</strong>
      </div>
      <p>
        月令本气{chart.structureEvidence.monthCommand.mainStem}，对日主为{chart.structureEvidence.monthCommand.mainTenGod}。
        同气藏干{chart.structureEvidence.sameQiRoots.length
          ? `见于${chart.structureEvidence.sameQiRoots.map(item => `${item.pillar}${item.branch}`).join('、')}`
          : '未见'}；同类透干{chart.structureEvidence.peerStems.join('、') || '未见'}；生扶透干{chart.structureEvidence.resourceStems.join('、') || '未见'}。
      </p>
      <em>{chart.structureEvidence.note}</em>
    </div>
    <div className="bazi-elements">
      <div className="bazi-side-title">
        <span>五行气势</span>
        <strong>{chart.dominantElement}气较显</strong>
      </div>
      {chart.elements.map(item => <ElementBar key={item.name} item={item} />)}
      <ElementBasisNote chart={chart} />
    </div>
    <div className="bazi-strength-card">
      <div className="bazi-side-title">
        <span>旺衰与喜忌</span>
        <strong>日主同五行 {same?.percent ?? 0}%</strong>
      </div>
      <p>月令看得时，通根看得地，透干看生扶与克泄。五行占比只反映分布，不能单凭比例断身强身弱。</p>
      <p>补偏线索：{chart.usefulElements.join('、') || '待核'}。{chart.missingElements.length
        ? '盘面少见' + chart.missingElements.join('、') + '，不代表一定要补。'
        : '喜忌还要结合调候、格局和全局流通。'}</p>
    </div>
    <details className="bazi-health-card">
      <summary>{chart.healthReference.title} · 非医学判断</summary>
      <p>{chart.healthReference.summary}</p>
      <div className="bazi-health-focus">
        {chart.healthReference.focus.map(item => (
          <article key={item.element} data-tone={item.tone}>
            <span data-element={item.element}>{item.element}{item.percent}%</span>
            <strong>{item.tone === 'strong' ? '分布偏显' : item.tone === 'weak' ? '分布较少' : '分布中段'}</strong>
            <small>{item.rhythm}</small>
          </article>
        ))}
      </div>
      <em>{chart.healthReference.safetyNote}</em>
    </details>
  </div>;
}

function getCurveCoordinate(point: BaziLuckCurvePoint, index: number, total: number) {
  const width = 640;
  const height = 160;
  const padX = 28;
  const padY = 18;
  const x = total <= 1 ? width / 2 : padX + (index / (total - 1)) * (width - padX * 2);
  const y = height - padY - ((point.score - 18) / 70) * (height - padY * 2);
  return { x, y };
}

function getCurvePolyline(points: BaziLuckCurvePoint[]) {
  return points
    .map((point, index) => {
      const { x, y } = getCurveCoordinate(point, index, points.length);
      return `${x},${y}`;
    })
    .join(' ');
}

export function BaziCurve({ chart, loading, onSelect }: {
  chart: BaziChart; loading: boolean; onSelect: (year: number) => void;
}) {
  const [activeCurve, setActiveCurve] = useState<BaziLuckCurveDomain>('overall');
  const activeCurvePoints = chart.luck.luckCurves[activeCurve];
  if (baziCertainty(chart).dayPending) {
    return <p className="bazi-empty-note">日主待确认，暂不按十神生成岁运结构线。</p>;
  }
  const activeCurveTab = BAZI_CURVE_TABS.find(item => item.id === activeCurve) ?? BAZI_CURVE_TABS[0];
  const current = activeCurvePoints.find(item => item.year === chart.luck.currentYear);
  return (
    <div className="bazi-curve-board">
      <div className="bazi-luck-title">
        <h2>岁运主题</h2>
        <strong>{activeCurveTab.helper}</strong>
      </div>
      <p className="bazi-curve-method">曲线反映同一时段内十神、五行与合冲的关联程度，不代表吉凶。</p>
      <div role="group" className="bazi-curve-tabs" aria-label="岁运结构维度">
        {BAZI_CURVE_TABS.map(tab => (
          <button
            key={tab.id}
            type="button"
            aria-pressed={activeCurve === tab.id}
            onClick={() => setActiveCurve(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {activeCurvePoints.length > 0 ? (
        <>
          <div className="bazi-curve-chart" aria-label="大运内流年主题相对显著度">
            <svg viewBox="0 0 640 180" role="img" aria-label="岁运主题相对显著度线，不代表吉凶高低">
              {[48, 96, 144].map(y => <line key={y} x1="28" x2="612" y1={y} y2={y} />)}
              <polyline points={getCurvePolyline(activeCurvePoints)} />
              {activeCurvePoints.map((point, index) => {
                const { x, y } = getCurveCoordinate(point, index, activeCurvePoints.length);
                return (
                  <g key={point.year}>
                    <circle cx={x} cy={y} r={point.year === chart.luck.currentYear ? 5 : 3.5} data-current={point.year === chart.luck.currentYear} />
                    <text x={x} y="174">{point.year}</text>
                  </g>
                );
              })}
            </svg>
          </div>
          <div className="bazi-curve-list" role="group" aria-label="查看流年">
            {activeCurvePoints.map(point => (
              <button
                key={point.year}
                type="button"
                aria-pressed={point.year === chart.luck.currentYear}
                onClick={() => onSelect(point.year)}
                disabled={loading}
              >
                <span>{point.year}</span>
                <strong>{point.ganZhi}</strong>
                <small>{point.tenGod}</small>
              </button>
            ))}
          </div>
          {current && <article className="bazi-curve-focus">
            <strong>{current.year}年 · {current.ganZhi} · {current.tenGod}</strong>
            <p>{current.drivers.join('；')}</p>
            <small>{current.note}</small>
          </article>}
        </>
      ) : (
        <p className="bazi-empty-note">当前岁运资料不足，暂不生成结构线。</p>
      )}
    </div>
  );
}

export function BaziRelations({ chart }: { chart: BaziChart }) {
  const [showAllRelations, setShowAllRelations] = useState(false);
  return (
    <div className="bazi-relation-board">
      <div className="bazi-luck-title">
        <h2>合冲刑害</h2>
        <strong>{chart.luck.auxiliaryPillars.length ? '原局与' + chart.luck.auxiliaryPillars.map(item => item.label).join('、') : '原局'}</strong>
      </div>
      {chart.luck.relations.length > 0 ? (
        <>
          <div className="bazi-relation-grid">
            {(showAllRelations ? chart.luck.relations : chart.luck.relations.slice(0, 4)).map(relation => (
              <article key={relation.id} data-tone={relation.tone}>
                <span>{relation.type}</span>
                <strong>{relation.pattern}</strong>
                <em>{relation.participants.join('、')}</em>
                <p>{relation.note}</p>
              </article>
            ))}
          </div>
          {chart.luck.relations.length > 4 && (
            <button
              type="button"
              className="bazi-relation-toggle"
              aria-expanded={showAllRelations}
              onClick={() => setShowAllRelations(value => !value)}
            >
              {showAllRelations ? '收起其余关系' : `查看其余 ${chart.luck.relations.length - 4} 项`}
            </button>
          )}
        </>
      ) : (
        <p className="bazi-empty-note">{chart.luck.direction === '待确认' ? '出生时段跨节界，运限待核。' : '所选时段未见明显的合冲刑害。'}</p>
      )}
    </div>
  );
}
