import { describe, expect, it } from 'vitest';
import { generateChart } from '@/lib/ziwei/algorithm';

const chart = generateChart({
  year: 1987,
  month: 7,
  day: 10,
  hour: 8,
  gender: 'male',
});

describe('紫微宫位星曜数据', () => {
  it('保留主星、辅曜、煞曜与杂曜', () => {
    const stars = chart.palaces.flatMap(palace => palace.stars);
    const starTypes = new Set(stars.map(star => star.type));

    expect(starTypes).toEqual(new Set(['major', 'lucky', 'sha', 'minor']));
    expect(stars.length).toBeGreaterThan(50);
    expect(stars.some(star => star.type === 'minor')).toBe(true);
  });

  it('保留主星的庙旺平陷标记', () => {
    const majorStars = chart.palaces.flatMap(palace => palace.stars.filter(star => star.type === 'major'));

    expect(majorStars.length).toBeGreaterThan(0);
    expect(majorStars.some(star => Boolean(star.brightnessLabel))).toBe(true);
  });

  it('每个宫位都包含四套十二神', () => {
    expect(chart.palaces).toHaveLength(12);
    chart.palaces.forEach(palace => {
      expect(palace.changsheng12).toBeTruthy();
      expect(palace.boshi12).toBeTruthy();
      expect(palace.jiangqian12).toBeTruthy();
      expect(palace.suiqian12).toBeTruthy();
    });
  });

  it('保留盘心使用的命主、身主与五行局事实', () => {
    expect(chart.soulMaster).toBeTruthy();
    expect(chart.bodyMaster).toBeTruthy();
    expect(chart.wuxingJuName).toMatch(/[木火土金水][二三四五六]局/);
  });
});
