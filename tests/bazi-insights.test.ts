import { describe, expect, it } from 'vitest';
import { generateBaziChart } from '../lib/bazi/algorithm';
import { buildBaziLocalReading } from '../lib/bazi/local-reading';
import { buildBaziInsightAiPrompt } from '../lib/bazi/prompts';
import type { BaziBirthInfo, BaziChart, BaziInsight } from '../lib/bazi/types';

function sample(changes: Partial<BaziBirthInfo> = {}) {
  return generateBaziChart({
    year: 1993, month: 9, day: 12, hour: 5, clockHour: 10, clockMinute: 8, gender: 'female',
    targetYear: 2026, targetMonth: 5, targetDay: 15, targetHour: 12, targetMinute: 0,
    ...changes,
  });
}

function summary(chart: BaziChart, id: BaziInsight['id']) {
  return chart.insights.find(item => item.id === id)!.summary;
}

describe('八字主题卡与本地复盘', () => {
  it('同月不同日既换盘面依据，也换能用实际经历核对的问题', () => {
    const first = sample();
    const second = sample({ day: 16 });
    expect(summary(first, 'career')).toMatch(/辛酉.*正财.*报酬.*？/);
    expect(summary(second, 'career')).toMatch(/辛酉.*劫财.*分工.*？/);
    expect(summary(first, 'relationship')).toMatch(/丙申.*偏财.*改计划.*？/);
    expect(summary(second, 'relationship')).toMatch(/庚子.*伤官.*不同意见.*？/);
    for (const chart of [first, second]) {
      for (const { summary: text } of chart.insights) {
        expect(text).not.toMatch(/你是|你会|必定|注定|正缘|适合从事|喜用神|身强|身弱|undefined/);
        expect(text).not.toContain(chart.solarText);
        expect(text).toContain('？');
      }
    }
  });

  it('快捷提问和卡片追问都聚焦当前主题，不被术语、提示尾注或其他栏目截走', () => {
    const chart = sample();
    for (const [id, prompt] of [
      ['career', '从十神和月令来看，我在怎样的工作分工里容易发挥长处？'],
      ['career', '请看事业财运'],
      ['relationship', '相处时，我可能忽略哪些沟通细节？能举个具体的例子吗？'],
      ['temperament', '从日主和月令看，我最值得先理解的特点是什么？请给一个日常例子。'],
    ] as const) {
      const answer = buildBaziLocalReading(chart, prompt);
      expect(answer).toContain(summary(chart, id));
      expect(answer).not.toMatch(/流年提示|流时|合冲刑害|经典依据|岁运结构线/);
      expect(answer.length).toBeLessThan(180);
    }
    for (const card of chart.insights) {
      const answer = buildBaziLocalReading(chart, buildBaziInsightAiPrompt(card, chart.luck.currentYear));
      expect(answer).toContain(card.summary);
      expect(answer).not.toMatch(/资料卡|经典依据|流时/);
    }
    expect(buildBaziLocalReading(chart, '只说藏干是什么')).not.toContain(summary(chart, 'career'));
    expect(buildBaziLocalReading(chart, '请看2035年事业')).toContain('请先把观察时间切到');
  });

  it('合问两个主题时各答一个问题，术语里的“关系”不当作感情', () => {
    const chart = sample();
    const both = buildBaziLocalReading(chart, '事业和感情一起看');
    expect(both).toContain(summary(chart, 'career'));
    expect(both).toContain(summary(chart, 'relationship'));
    expect(both).not.toMatch(/流年提示|资料卡/);
    const term = buildBaziLocalReading(chart, '十神和日主是什么关系？');
    expect(term).toContain('十神是十种关系');
    expect(term).toContain('丙火日主');
    expect(term).not.toMatch(/替对方表态|流年提示|资料卡/);
    const work = buildBaziLocalReading(chart, '工作中和同事相处怎么沟通？');
    expect(work).toContain(summary(chart, 'career'));
    expect(work).not.toContain(summary(chart, 'relationship'));
  });

  it('时辰未知但当地整天没有跨换日点时，保留能核对的月柱和日柱', () => {
    const chart = sample({ unknownTime: true, hour: 0, clockHour: undefined, clockMinute: undefined, longitude: 105 });
    expect(chart.pillars[2].isApproximate).toBe(false);
    const answer = buildBaziLocalReading(chart, '事业和感情');
    expect(answer).toContain('时辰不详');
    expect(answer).toContain(chart.pillars[1].tenGodBranch);
    expect(answer).toContain(chart.pillars[2].tenGodBranch);
    expect(answer).not.toContain(chart.pillars[3].ganZhi);
  });

  it('时辰不详或子时可能换日时，不把暂排日柱、时柱和十神当成事实', () => {
    for (const chart of [
      sample({ unknownTime: true, hour: 0, clockHour: undefined, clockMinute: undefined }),
      sample({ sourceTimePrecision: 'shichen', hour: 0, clockHour: 0 }),
    ]) {
      expect(chart.pillars[2].isApproximate).toBe(true);
      for (const prompt of ['工作分工', '感情沟通', '月令十神']) {
        const answer = buildBaziLocalReading(chart, prompt);
        expect(answer).toContain('待确认');
        expect(answer).not.toContain(chart.pillars[2].ganZhi);
        expect(answer).not.toContain(chart.pillars[3].ganZhi);
        expect(answer).not.toContain(chart.pillars[1].tenGodBranch);
      }
    }
  });

  it('只知时辰跨立春或精确到交节分钟时，事业卡不锁定月令，日支仍可单独核对', () => {
    const birth = { year: 2024, month: 2, day: 4, hour: 8, clockHour: 16, clockMinute: 27 };
    const interval = sample({ ...birth, sourceTimePrecision: 'shichen' });
    for (const chart of [interval, sample(birth)]) {
      const answer = buildBaziLocalReading(chart, '看事业');
      expect(answer).toContain('月柱待确认');
      expect(answer).not.toContain(chart.pillars[1].ganZhi);
      expect(summary(chart, 'relationship')).toContain(chart.pillars[2].ganZhi);
    }
    expect(summary(interval, 'timing')).toContain('年柱待确认');
    expect(summary(sample({ ...birth, clockMinute: 28 }), 'career')).toContain('丙寅');
  });

  it('切换观察时间只改变流年卡，不用年度主题解释出生盘或猜测伴侣', () => {
    const before = sample({ targetYear: 2024, targetMonth: 2, targetDay: 4, targetHour: 16, targetMinute: 27 });
    const after = sample({ targetYear: 2024, targetMonth: 2, targetDay: 4, targetHour: 16, targetMinute: 28 });
    expect(summary(before, 'timing')).toMatch(/癸卯.*乙丑/);
    expect(summary(after, 'timing')).toMatch(/甲辰.*丙寅/);
    for (const id of ['career', 'relationship', 'temperament'] as const) {
      expect(summary(after, id)).toBe(summary(before, id));
    }
  });

  it('收入问题限定在天干标记与实际账目，不把财星当作收益', () => {
    const prompt = '我的收入和开支习惯中，哪一点最值得对照现实核实？请说明财星的依据与局限。';
    expect(buildBaziLocalReading(sample(), prompt)).toMatch(/辛酉.*正财[\s\S]*账单/);
    expect(buildBaziLocalReading(sample({ day: 16 }), prompt)).toContain('没有直接标出正财或偏财');
    expect(buildBaziLocalReading(sample({ unknownTime: true }), prompt)).toContain('先不按暂排');
  });
});
