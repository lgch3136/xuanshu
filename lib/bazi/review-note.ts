import { getAllBaziClassicSources, getBaziClassicSource, searchBaziClassicPassages } from './classics';
import { getBaziInsightClassicQuery } from './prompts';
import { baziCertainty } from './certainty';
import type { BaziChart, BaziInsight } from './types';

type ReviewInsight = Pick<BaziInsight, 'id' | 'title' | 'summary'>;

function formatPillars(chart: BaziChart) {
  if (chart.pillars.some(p => p.isApproximate)) {
    return chart.pillars.map(p => p.label + (p.isApproximate ? '待确认' : p.ganZhi)).join('，');
  }
  const plain = chart.pillars.map(pillar => pillar.ganZhi).join('、');
  const labelled = chart.pillars
    .map(pillar => pillar.label + pillar.ganZhi)
    .join('，');
  return `${plain}（${labelled}）`;
}

function formatElementBalance(chart: BaziChart) {
  return chart.elements.map(item => `${item.name}${item.percent}%`).join(' / ');
}

function formatElementBasis(chart: BaziChart) {
  return chart.elementBasis === 'three-pillars-estimate'
    ? '年/月/日三柱估算，暂排时柱未纳入评分'
    : '四柱综合评分';
}

function getCurrentAnnualNote(chart: BaziChart) {
  return chart.luck.annualNotes.find(note => note.id === `annual-${chart.luck.currentYear}`);
}

export function buildBaziReviewNote(chart: BaziChart, insight?: ReviewInsight) {
  const focus = insight ?? chart.insights[0];
  const currentDaYun = chart.luck.currentDaYun;
  const currentAnnual = getCurrentAnnualNote(chart);
  const { dayPending, monthPending, estimatedStart } = baziCertainty(chart);
  const passages = searchBaziClassicPassages(getBaziInsightClassicQuery(focus), chart, 3);
  const sourceLedger = getAllBaziClassicSources()
    .map(source => `《${source.source}》${source.accessStatus}/${source.reliability}`)
    .join('；');

  const lines = [
    '# 玄枢八字复盘摘要',
    '',
    `出生信息：${chart.solarText}；${chart.lunarText}。`,
    `四柱：${formatPillars(chart)}。`,
    dayPending ? '日主：待确认，暂不取十神。' : `日主：${chart.dayMaster.title}，${chart.dayMaster.description}`,
    dayPending || monthPending
      ? `五行分布（暂排）：${formatElementBalance(chart)}；依据：${formatElementBasis(chart)}。暂不判断旺衰或补偏。`
      : `五行气势：${formatElementBalance(chart)}；依据：${formatElementBasis(chart)}；较显：${chart.dominantElement}；补偏线索（非喜用判定）：${chart.usefulElements.join('、') || '待结合原局细看'}；盘面较少：${chart.missingElements.join('、') || '无明显缺项'}。`,
    ...chart.uncertaintyNotes.map(note => `不确定性：${note}`),
    '',
    `## 当前主题：${focus.title}`,
    focus.summary,
    '',
    '## 岁运提示',
    `观察时刻：${chart.luck.currentYear}年${chart.luck.currentMonth}月${chart.luck.currentDay}日 ${String(chart.luck.currentHour).padStart(2, '0')}:${String(chart.luck.currentMinute).padStart(2, '0')}（北京时间）。`,
    monthPending || estimatedStart ? `大运：${currentDaYun && !currentDaYun.isBeforeStart && !chart.birthInfo.unknownTime ? '暂排' + currentDaYun.ganZhi + '，' : ''}交运时间待确认。`
      : currentDaYun?.isBeforeStart ? '大运：所选时刻尚未起运。'
      : currentDaYun
      ? `大运：${currentDaYun.ganZhi}（${currentDaYun.yearRange}，${currentDaYun.ageRange}）${chart.luck.currentDaYunNote ? `；${chart.luck.currentDaYunNote.theme} 提醒：${chart.luck.currentDaYunNote.caution}` : ''}`
      : `大运：${chart.luck.startAgeText}起运，当前未落入大运段。`,
    currentAnnual && dayPending ? `流年：${currentAnnual.label}${currentAnnual.ganZhi}，十神待确认。`
      : currentAnnual
      ? `流年：${currentAnnual.label}${currentAnnual.ganZhi}为${currentAnnual.tenGod}；${currentAnnual.theme} 提醒：${currentAnnual.caution}`
      : `流年：当前未生成${chart.luck.currentYear}年的专项提示。`,
    '',
    '## 本地经典依据',
    ...passages.map((passage) => {
      const source = getBaziClassicSource(passage.source);
      const sourceStatus = source
        ? `版本/状态：${source.edition}；${source.accessStatus}；${source.reliability}。`
        : '版本/状态：来源台账待补。';
      const evidence = passage.textType === '原文短摘'
        ? `原文短摘“${passage.excerpt}”`
        : `编校摘要：${passage.excerpt}`;
      return `- 资料卡《${passage.source}》${passage.section}「${passage.title}」：${sourceStatus} ${evidence} ${passage.note} 盘面用法：${passage.chartUse} 边界：${passage.boundary}`;
    }),
    '',
    `来源状态：${sourceLedger}。这些是本地原则索引、原文短摘、编校摘要和外部入口台账，不是完整校勘全文库。`,
    '',
    '边界提醒：本摘要用于自我观察和复盘讨论，不构成医疗、法律、投资或重大人生决策建议；现实选择仍需结合事实、专业意见和个人意愿。',
  ];

  return lines.join('\n');
}
