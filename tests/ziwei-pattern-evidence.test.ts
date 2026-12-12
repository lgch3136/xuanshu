import { describe, expect, it } from 'vitest';
import { generateChart } from '@/lib/ziwei/algorithm';
import { detectPatterns } from '@/lib/ziwei/patterns';

function sample(month: number, day: number) {
  return generateChart({ year: 1987, month, day, hour: 8, gender: 'male' });
}

describe('格局的宫位证据', () => {
  it('杀破狼三星全是第二主星，交换同宫星序仍列出三宫', () => {
    const chart = sample(3, 19);
    const branches = chart.palaces.filter(p => [3, 7, 11].includes(p.branch));
    expect(branches.map(p => p.stars.filter(s => s.type === 'major').map(s => s.name))).toEqual([
      ['廉贞', '破军'], ['武曲', '贪狼'], ['紫微', '七杀'],
    ]);
    for (const palaces of [chart.palaces, chart.palaces.map(p => ({ ...p, stars: [...p.stars].reverse() }))]) {
      const patterns = detectPatterns({ ...chart, palaces });
      expect(patterns.find(p => p.name === '杀破狼')?.palaces).toEqual(['财帛', '命宫', '官禄']);
      expect(patterns.find(p => p.name === '武贪格')?.palaces).toEqual(['命宫']);
      expect(patterns.find(p => p.name === '廉杀羊')?.palaces).toEqual(['财帛', '命宫', '官禄']);
    }
  });

  it.each([
    [1, 11, '铃贪格', ['迁移']],
    [1, 15, '火贪格', ['官禄']],
    [1, 5, '双禄朝垣', ['命宫', '迁移']],
    [1, 5, '魁钺同会', ['官禄', '迁移']],
    [2, 1, '阳梁昌禄', ['财帛', '命宫', '迁移']],
    [2, 1, '三奇加会', ['财帛', '官禄']],
    [2, 1, '科权双会', ['财帛', '官禄']],
    [2, 1, '昌曲同会', ['财帛', '迁移']],
  ] as const)('%i月%i日 %s 只列有条件星的宫，同宫不重复', (month, day, name, palaces) => {
    const result = detectPatterns(sample(month, day)).find(p => p.name === name);
    expect(result).toMatchObject({ palaces, kind: '命宫格局索引', level: 'neutral' });
  });

  it('区分独坐、双主星和另列的紫府，不把会照写成同宫叠加', () => {
    const ziWei = (month: number, day: number) => detectPatterns(sample(month, day)).find(p => p.name === '紫微入命');
    expect(ziWei(5, 13)?.conditions?.required).toEqual(['紫微与贪狼同坐命宫']);
    expect(ziWei(5, 13)?.description).not.toContain('独坐');
    expect(ziWei(2, 7)?.conditions?.required).toEqual(['紫微独坐命宫']);
    const patterns = detectPatterns(sample(1, 7));
    expect(patterns.find(p => p.name === '武贪格')?.conditions?.bonus).toContain('命宫三方四正见火星或铃星');
    expect(patterns.some(p => ['火贪格', '铃贪格'].includes(p.name))).toBe(false);
  });

  it.each([[1, '紫府同宫', '再会昌曲'], [11, '天同天梁格', '文昌会照']] as const)(
    '1月%i日 %s 以组合宫而非命宫核对文昌', (day, name, bonus) => {
      const chart = sample(1, day);
      const chang = chart.palaces.find(p => p.stars.some(s => s.name === '文昌'))!;
      expect([chart.mingGongBranch, chang.branch, chang.name]).toEqual([5, 2, '子女']);
      const pattern = detectPatterns(chart).find(p => p.name === name);
      expect(pattern).toMatchObject({ palaces: ['子女'], kind: '宫位组合索引' });
      expect(pattern?.conditions?.bonus).toContain(bonus);
    },
  );
});
