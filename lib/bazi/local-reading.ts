import { LOCAL_READING_LABEL, localReadingLimit, matchesClassicTitle, requestedClassicTitles } from '@/lib/shared/interpretation-context';
import { getAllBaziClassicPassages, getAllBaziClassicSources, getBaziClassicEntries, getBaziClassicSource, searchBaziClassicPassages } from './classics';
import type { BaziChart } from './types';
import { baziCertainty } from './certainty';

function classicsText(chart: BaziChart, prompt: string) {
  const sources = getAllBaziClassicSources();
  const requested = requestedClassicTitles(prompt, sources.flatMap(source => [source.source, source.canonicalTitle]));
  const named = sources.filter(source => requested.some(title =>
    matchesClassicTitle(title, source.source) || matchesClassicTitle(title, source.canonicalTitle)));
  const passage = requested.length
    ? getAllBaziClassicPassages().find(item => named.some(source => source.source === item.source))
    : searchBaziClassicPassages(prompt, chart, 1)[0];
  if (!passage) return '本地资料不足以核对指定书目或篇句，不能用其他书的摘录替代。';
  const source = getBaziClassicSource(passage.source);
  const entries = requested.length ? named : getBaziClassicEntries(prompt, chart).slice(0, 2);
  const index = entries.map(entry => `来源《${entry.source}》`).join('、');
  return [
    `**经典依据**：${index}。`,
    `资料卡《${passage.source}》${passage.section}（${passage.textType}）：${passage.excerpt}`,
    source && `资料卡状态：${source.edition}，${source.reliability}。本地状态：${source.localStatus}。`,
    `用法：${passage.chartUse} 边界：${passage.boundary}`,
  ].filter(Boolean).join('\n');
}

export function compactBaziChart(chart: BaziChart) {
  return {
    birthInfo: {
      gender: chart.birthInfo.gender,
      unknownTime: chart.birthInfo.unknownTime,
      targetYear: chart.birthInfo.targetYear,
      targetMonth: chart.birthInfo.targetMonth,
      targetDay: chart.birthInfo.targetDay,
      targetHour: chart.birthInfo.targetHour,
      targetMinute: chart.birthInfo.targetMinute,
    },
    dayMaster: chart.dayMaster,
    structureEvidence: chart.structureEvidence,
    methodology: chart.methodology,
    usefulElements: chart.usefulElements,
    dominantElement: chart.dominantElement,
    missingElements: chart.missingElements,
    elementBasis: chart.elementBasis,
    uncertaintyNotes: chart.uncertaintyNotes,
    pillars: chart.pillars.map(pillar => ({
      label: pillar.label,
      ganZhi: pillar.ganZhi,
      stem: pillar.stem,
      branch: pillar.branch,
      tenGodStem: pillar.tenGodStem,
      tenGodBranch: pillar.tenGodBranch,
      tenGodBranches: pillar.tenGodBranches,
      hiddenStems: pillar.hiddenStems,
      hiddenStemProfiles: pillar.hiddenStemProfiles,
      naYin: pillar.naYin,
      lifeStage: pillar.lifeStage,
      xunKong: pillar.xunKong,
      isApproximate: pillar.isApproximate,
    })),
    elements: chart.elements,
    luck: {
      direction: chart.luck.direction,
      startAgeText: chart.luck.startAgeText,
      currentYear: chart.luck.currentYear,
      currentMonth: chart.luck.currentMonth,
      currentDay: chart.luck.currentDay,
      currentHour: chart.luck.currentHour,
      currentMinute: chart.luck.currentMinute,
      observationNote: chart.luck.observationNote,
      currentDaYun: chart.luck.currentDaYun,
      currentAnnual: chart.luck.currentAnnual,
      currentLiuYue: chart.luck.currentLiuYue,
      currentLiuRi: chart.luck.currentLiuRi,
      currentLiuShi: chart.luck.currentLiuShi,
      annualFortunes: chart.luck.annualFortunes,
      monthlyFortunes: chart.luck.monthlyFortunes,
      auxiliaryPillars: chart.luck.auxiliaryPillars,
      currentDaYunNote: chart.luck.currentDaYunNote,
      annualNotes: chart.luck.annualNotes,
      relations: chart.luck.relations,
      luckCurve: chart.luck.luckCurve.map(({ domain, year, age, ganZhi, tenGod, note, drivers }) => ({
        domain, year, age, ganZhi, tenGod, note, drivers,
      })),
      luckCurves: Object.fromEntries(Object.entries(chart.luck.luckCurves).map(([domain, points]) => [
        domain,
        points.map(({ domain: pointDomain, year, age, ganZhi, tenGod, note, drivers }) => ({
          domain: pointDomain,
          year,
          age,
          ganZhi,
          tenGod,
          note,
          drivers,
        })),
      ])),
    },
    healthReference: chart.healthReference,
    classicSources: getAllBaziClassicSources().map(source => ({
      source: source.source,
      canonicalTitle: source.canonicalTitle,
      edition: source.edition,
      accessStatus: source.accessStatus,
      localStatus: source.localStatus,
      reliability: source.reliability,
      note: source.note,
      sourceUrl: source.sourceUrl,
    })),
    classicPassages: searchBaziClassicPassages('八字总览 大运 流年 月令 十神 五行', chart, 6),
    taiYuan: chart.taiYuan,
    mingGong: chart.mingGong,
    shenGong: chart.shenGong,
  };
}

export function buildBaziLocalReading(
  chart: BaziChart,
  prompt = '八字总览',
  _options: { redactBirth?: boolean } = {},
) {
  const { luck, dayMaster, structureEvidence } = chart;
  const { unknownTime: unknown, dayPending, monthPending, estimatedStart } = baziCertainty(chart);
  const limit = localReadingLimit(prompt, {
    year: luck.currentYear, month: luck.currentMonth, day: luck.currentDay,
    hour: luck.currentHour, minute: luck.currentMinute,
  });
  if (limit) return `${LOCAL_READING_LABEL}\n\n${limit}`;
  const topic = prompt.split(/[？。\n]/)[0];
  const pillars = chart.pillars.filter(pillar => !unknown || pillar.key !== 'time');
  const lines = [LOCAL_READING_LABEL];
  const command = structureEvidence.monthCommand;
  const day = `${dayMaster.stem}${dayMaster.element}日主`;
  const month = monthPending ? '月柱接近交节，月令待确认'
    : dayPending ? `月令是${command.branch}，本气是${command.mainStem}；日柱可能跨过换日点，十神待确认`
      : `月令是${command.branch}，本气${command.mainStem}，对${day}来说是${command.mainTenGod}`;
  if (unknown) {
    lines.push('时辰不详，五行百分比为年、月、日三柱估算。时柱仅暂排，不纳入评分。');
  }
  if (/《|原文|出处|书中/.test(topic)) {
    lines.push(classicsText(chart, prompt));
    return lines.join('\n\n');
  }
  if (/健康|疾病|用药|寿命|治疗/.test(topic)) {
    lines.push('八字不能判断疾病、治疗方案或寿命。若有不适，请把症状、持续时间和变化记录下来，向医生咨询。');
    return lines.join('\n\n');
  }
  // 快捷提问也会提到月令、十神；先回答用户要复盘的事，再处理单独的术语提问。
  const work = /事业|工作|职业|职场|创业|升职|跳槽|转岗|同事/.test(topic);
  const relationship = /感情|婚|恋|伴侣|亲密关系|相亲/.test(topic)
    || (!work && /相处|沟通|人际关系|^关系$/.test(topic));
  const money = /财运|财气|财星|收入|开支|工资|预算|投资/.test(topic);
  const timing = /流年|流月|流日|流时|大运|岁运|时刻|今年|明年|去年|\d{4}年/.test(topic);
  const detailed = /合冲|结构线|经典依据|详细|详解/.test(topic);
  const temperament = /性情|性格|习惯.*长处|日主和月令.*特点/.test(topic);
  const focus = chart.insights.filter(item =>
    (item.id === 'career' && work) || (item.id === 'relationship' && relationship)
    || (item.id === 'temperament' && temperament));
  if (focus.length) {
    lines.push(...focus.map(item => item.summary));
    if (work && relationship) {
      lines.push('这两处标记只是复盘的起点，不能据此决定工作或关系的去留。');
    } else if (relationship) {
      lines.push('盘面不能替对方表态，能核对的是你们说过的话和后来做的事。');
    } else if (work) {
      lines.push('盘面不能判断你适合哪份工作或能挣多少，实际分工和回报要看具体约定。');
    }
    if (!timing && !detailed) return lines.join('\n\n');
  } else if (money && !timing && !detailed) {
    const wealth = pillars.find(p => !p.isApproximate && /^(正财|偏财)$/.test(p.tenGodStem));
    lines.push(dayPending || monthPending
      ? '出生时间接近换日或交节，先不按暂排的十神判断财星。'
      : wealth
        ? `${wealth.label}${wealth.ganZhi}的天干“${wealth.stem}”标为“${wealth.tenGodStem}”，这是盘里一处财星。`
        : `这张盘是${day}，只看已确认的天干，没有直接标出正财或偏财。`);
    lines.push('财星不能说明实际收入。翻看最近一个月的账单，哪笔收入或开支和预算差得最多？');
    return lines.join('\n\n');
  } else if (/月令|藏干|日主|十神|五行/.test(topic)) {
    if (/日主/.test(topic)) lines.push(dayPending
      ? '日主指日柱的天干。出生时段可能跨过换日点，日主待确认。'
      : `日主指日柱的天干。这张盘是${day}。`);
    if (/十神/.test(topic)) lines.push('十神是十种关系的名称，表示其他天干和日主（日柱的天干）之间的关系。');
    if (/月令|十神/.test(topic)) lines.push(`月令指月柱的地支。${month}。`);
    if (/藏干/.test(topic)) {
      const detail = pillars.map(p => `${p.label}${p.isApproximate ? '（暂排）' : ''}${p.branch}藏${p.hiddenStems.join('、')}`).join('；');
      lines.push(`藏干是地支中所含的天干。${detail}。`);
    }
    if (/五行/.test(topic)) lines.push(`${dayPending || monthPending ? '以下为暂排分布：' : ''}${chart.elements.map(item => item.name + item.percent + '%').join('、')}。占比只描述分布，不能据此断定旺衰或喜用神。`);
    return lines.join('\n\n');
  }

  const annual = luck.currentAnnual;
  const period = luck.currentDaYun;
  if (timing && !detailed && !/流日|流时|时刻/.test(topic)) {
    const reminder = chart.insights.find(item => item.id === 'timing');
    if (reminder) lines.push(reminder.summary);
    if (/大运/.test(topic) && period) {
      lines.push(estimatedStart ? (unknown || period.isBeforeStart ? '起运日期需要核实出生时刻，暂不指定唯一大运。'
        : `所选时刻暂排为${period.ganZhi}大运，交运日期待核。`)
        : period.isBeforeStart ? '所选时刻尚未起运。' : `所选时刻的大运是${period.ganZhi}。`);
    }
    if (luck.observationNote) lines.push(luck.observationNote);
    return lines.join('\n\n');
  }
  const basis = pillars.map(p => p.ganZhi + (p.isApproximate ? '（待确认）' : '')).join('、');
  const facts = `**${unknown ? '三柱暂排' : '本命'}**：${basis}。${month}。单凭这一点不能定强弱。`;
  if (!timing) lines.push(facts);
  const year = luck.currentYear;
  const clock = luck.currentLiuShi?.subLabel;
  const flow = [annual && `${year}年${annual.ganZhi}`, luck.currentLiuYue && `流月${luck.currentLiuYue.ganZhi}`,
    luck.currentLiuRi && `流日${luck.currentLiuRi.ganZhi}`, luck.currentLiuShi && `流时${luck.currentLiuShi.ganZhi}`];
  if (annual) lines.push(`**所选时刻${clock ? ' ' + clock : ''}**：${flow.filter(Boolean).join('、')}。这里的年份指观察时刻，不代表全年都用同一组干支。`);
  if (luck.observationNote) lines.push(luck.observationNote);
  if (timing) lines.push(facts);
  if (period && estimatedStart) lines.push('交运日期按暂排时间估算，需要核实出生时刻。');
  if (period?.isBeforeStart && !estimatedStart) lines.push('所选时刻尚未起运。');
  else if (period && !period.isBeforeStart && !dayPending && !unknown) {
    lines.push(`当前大运：${period.ganZhi}。当前大运提示：${period.ganZhi}为${period.tenGodStem}（按天干对日主取十神）。`);
  }
  if (annual && !unknown && !dayPending) {
    lines.push(`${year}流年提示：${annual.ganZhi}为${annual.tenGodStem}，指流年天干与日主的关系，不是事件预告。`);
  }
  if (/合冲|刑害/.test(topic)) {
    const relations = luck.relations.filter(item => !unknown || !item.participants.some(label => label.startsWith('大运')));
    if (relations.length) lines.push(`合冲刑害：${relations.slice(0, 2).map(item => item.participants.join('、') + '见' + item.pattern).join('；')}。有合不等于合化，有冲也不等于出事。`);
  }
  if (/结构线/.test(topic)) {
    lines.push('岁运结构线：只反映同一大运内的关联密度，不代表收入或升职概率。');
  }
  if (/经典依据/.test(topic)) {
    lines.push(classicsText(chart, prompt));
  }
  if (work && money) lines.push('这些记录不构成医疗、法律、投资建议。');
  return lines.join('\n\n');
}
