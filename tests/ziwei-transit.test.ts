import { describe, expect, it } from 'vitest';
import { POST as postZiweiTransit } from '@/app/api/ziwei/transit/route';
import {
  generateDaXianTransitLayer,
  generateLiunianTransitLayer,
  generateLiuriTransitLayer,
  generateLiushiTransitLayer,
  generateLiuyueTransitLayer,
  generateZiweiTransitLayer,
} from '@/lib/ziwei/transit';
import type { BirthInfo, ZiweiTransitLayer } from '@/lib/ziwei/types';
import { ZIWEI_BRANCH_LAYOUT } from '@/lib/ziwei/constants';

const birthInfo: BirthInfo = {
  year: 1987,
  month: 7,
  day: 10,
  hour: 8,
  gender: 'male',
};

function expectCompletePalaceRearrangement(layer: ZiweiTransitLayer) {
  expect(layer.palaces).toHaveLength(12);
  expect(new Set(layer.palaces.map(palace => palace.branch)).size).toBe(12);
  expect(new Set(layer.palaces.map(palace => palace.name)).size).toBe(12);

  const mingPalaces = layer.palaces.filter(palace => palace.name === '命宫');
  expect(mingPalaces).toHaveLength(1);
  expect(layer.palaceBranch).toBe(mingPalaces[0].branch);
}

describe('紫微大限盘', () => {
  it('使用 horoscope 组装 34–43 岁大限十二宫、辅助星曜与四化', () => {
    const layer = generateDaXianTransitLayer(birthInfo, 34, 43);

    expect(layer).toMatchObject({
      key: 'daxian:34-43',
      scope: 'daxian',
      startAge: 34,
      endAge: 43,
      heavenlyStem: '戊',
      earthlyBranch: '申',
      palaceBranch: 8,
      siHua: {
        '贪狼': '禄',
        '太阴': '权',
        '右弼': '科',
        '天机': '忌',
      },
    });
    expect(layer.label).toContain('2020–2029年');
    expectCompletePalaceRearrangement(layer);

    const stars = layer.palaces.flatMap(palace => palace.stars);
    expect(new Set(stars.map(star => star.name))).toEqual(new Set([
      '运魁', '运钺', '运昌', '运曲', '运禄',
      '运羊', '运陀', '运马', '运鸾', '运喜',
    ]));
    expect(stars.every(star => star.scope === 'daxian')).toBe(true);
    expect(stars.filter(star => ['运羊', '运陀'].includes(star.name)).every(star => star.type === 'sha')).toBe(true);
    expect(stars.filter(star => ['运魁', '运钺', '运昌', '运曲', '运禄', '运马'].includes(star.name)).every(star => star.type === 'lucky')).toBe(true);
    expect(layer.palaces.every(palace => !palace.jiangqian12 && !palace.suiqian12)).toBe(true);
    expect(Object.keys(layer.siHua)).toHaveLength(4);
  });
});

describe('紫微流年盘', () => {
  it('组装 2026 年十二宫、辅助星曜、四化与两套流年十二神', () => {
    const layer = generateLiunianTransitLayer(birthInfo, 2026);

    expect(layer).toMatchObject({
      key: 'liunian:2026',
      scope: 'liunian',
      targetYear: 2026,
      nominalAge: 40,
      heavenlyStem: '丙',
      earthlyBranch: '午',
      palaceBranch: 6,
      siHua: {
        '天同': '禄',
        '天机': '权',
        '文昌': '科',
        '廉贞': '忌',
      },
    });
    expectCompletePalaceRearrangement(layer);

    const stars = layer.palaces.flatMap(palace => palace.stars);
    expect(new Set(stars.map(star => star.name))).toEqual(new Set([
      '流魁', '流钺', '流昌', '流曲', '流禄',
      '流羊', '流陀', '流马', '流鸾', '流喜', '年解',
    ]));
    expect(stars.every(star => star.scope === 'liunian')).toBe(true);
    expect(stars.filter(star => ['流羊', '流陀'].includes(star.name)).every(star => star.type === 'sha')).toBe(true);
    expect(stars.filter(star => ['流魁', '流钺', '流昌', '流曲', '流禄', '流马'].includes(star.name)).every(star => star.type === 'lucky')).toBe(true);
    expect(Object.keys(layer.siHua)).toHaveLength(4);
    layer.palaces.forEach(palace => {
      expect(palace.jiangqian12).toBeTruthy();
      expect(palace.suiqian12).toBeTruthy();
    });
    expect(new Set(layer.palaces.map(palace => palace.jiangqian12)).size).toBe(12);
    expect(new Set(layer.palaces.map(palace => palace.suiqian12)).size).toBe(12);
  });

  it('合参细运时按目标日期定位实际流年', () => {
    const beforeLunarNewYear = generateLiunianTransitLayer(birthInfo, {
      year: 2026,
      month: 2,
      day: 16,
      hour: 9,
      minute: 30,
    });
    const lunarNewYear = generateLiunianTransitLayer(birthInfo, {
      year: 2026,
      month: 2,
      day: 17,
      hour: 9,
      minute: 30,
    });

    expect(beforeLunarNewYear).toMatchObject({
      key: 'liunian:2026-02-16:09:30',
      heavenlyStem: '乙',
      earthlyBranch: '巳',
      lunarDate: '二〇二五年腊月廿九',
    });
    expect(lunarNewYear).toMatchObject({
      key: 'liunian:2026-02-17:09:30',
      heavenlyStem: '丙',
      earthlyBranch: '午',
      lunarDate: '二〇二六年正月初一',
    });
  });
});

describe('紫微三盘合参', () => {
  it('按同一地支对齐大限与流年十二宫，同时保留两层命宫和星曜来源', () => {
    const daxian = generateDaXianTransitLayer(birthInfo, 34, 43);
    const liunian = generateLiunianTransitLayer(birthInfo, 2026);
    const daxianByBranch = new Map(daxian.palaces.map(palace => [palace.branch, palace]));
    const liunianByBranch = new Map(liunian.palaces.map(palace => [palace.branch, palace]));

    for (let branch = 0; branch < 12; branch += 1) {
      const daxianPalace = daxianByBranch.get(branch);
      const liunianPalace = liunianByBranch.get(branch);
      expect(daxianPalace, `缺少地支 ${branch} 的大限宫`).toBeDefined();
      expect(liunianPalace, `缺少地支 ${branch} 的流年宫`).toBeDefined();
      expect(daxianPalace?.stars.every(star => star.scope === 'daxian')).toBe(true);
      expect(liunianPalace?.stars.every(star => star.scope === 'liunian')).toBe(true);
    }

    expect(daxian.palaceBranch).not.toBe(liunian.palaceBranch);
    expect(daxianByBranch.get(daxian.palaceBranch)?.name).toBe('命宫');
    expect(liunianByBranch.get(liunian.palaceBranch)?.name).toBe('命宫');
  });

  it('屏幕与分享共用巳午未申起首的十二宫方盘方向', () => {
    expect(ZIWEI_BRANCH_LAYOUT).toHaveLength(12);
    expect(ZIWEI_BRANCH_LAYOUT.filter(slot => slot.row === 0).map(slot => slot.branch)).toEqual([5, 6, 7, 8]);
    expect(new Set(ZIWEI_BRANCH_LAYOUT.map(slot => slot.branch)).size).toBe(12);
    expect(new Set(ZIWEI_BRANCH_LAYOUT.map(slot => `${slot.row}:${slot.col}`)).size).toBe(12);
  });
});

describe('紫微细运盘', () => {
  const target = { year: 2026, month: 8, day: 13, hour: 9, minute: 30 };

  it('从同一目标时刻生成流月、流日与流时十二宫和四化', () => {
    const liuyue = generateLiuyueTransitLayer(birthInfo, target);
    const liuri = generateLiuriTransitLayer(birthInfo, target);
    const liushi = generateLiushiTransitLayer(birthInfo, target);

    expect(liuyue).toMatchObject({
      key: 'liuyue:2026-08-13:09:30',
      scope: 'liuyue',
      heavenlyStem: '丙',
      earthlyBranch: '申',
      solarDate: '2026-08-13',
      lunarDate: '二〇二六年七月初一',
    });
    expect(liuri).toMatchObject({ scope: 'liuri', heavenlyStem: '己', earthlyBranch: '未' });
    expect(liushi).toMatchObject({
      scope: 'liushi',
      heavenlyStem: '己',
      earthlyBranch: '巳',
      timeLabel: '09:30 · 巳时',
    });

    [liuyue, liuri, liushi].forEach(layer => {
      expectCompletePalaceRearrangement(layer);
      expect(Object.keys(layer.siHua)).toHaveLength(4);
      expect(layer.palaces.every(palace => palace.stars.length === 0)).toBe(true);
    });
  });

  it('拒绝不存在的目标日期', () => {
    expect(() => generateLiushiTransitLayer(birthInfo, {
      year: 2026,
      month: 2,
      day: 30,
      hour: 9,
      minute: 30,
    })).toThrow('流时时刻超出支持范围');
  });
});

describe('紫微限运 API', () => {
  it('接受平铺出生信息并返回单个限运层', async () => {
    const response = await postZiweiTransit(new Request('http://localhost/api/ziwei/transit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...birthInfo, scope: 'liunian', targetYear: 2026 }),
    }));
    const layer = await response.json() as ZiweiTransitLayer;

    expect(response.status).toBe(200);
    expect(layer.key).toBe('liunian:2026');
    expect(layer.nominalAge).toBe(40);
    expect(layer.palaceBranch).toBe(6);
    expect(layer.palaces).toHaveLength(12);
  });

  it('拒绝超出范围的流年', async () => {
    const response = await postZiweiTransit(new Request('http://localhost/api/ziwei/transit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...birthInfo, scope: 'liunian', targetYear: 2101 }),
    }));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: expect.any(String) });
  });

  it.each(['liuyue', 'liuri', 'liushi'] as const)('用独立观察字段生成 %s，保持原出生盘', async scope => {
    const target = { year: 2030, month: 8, day: 13, hour: 23, minute: 30 };
    const response = await postZiweiTransit(new Request('http://localhost/api/ziwei/transit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...birthInfo,
        scope,
        targetYear: target.year,
        targetMonth: target.month,
        targetDay: target.day,
        targetHour: target.hour,
        targetMinute: target.minute,
      }),
    }));
    const layer = await response.json() as ZiweiTransitLayer;

    expect(response.status).toBe(200);
    expect(layer).toEqual(generateZiweiTransitLayer(birthInfo, { scope, ...target }));
    expect(layer.nominalAge).toBeGreaterThan(1);
  });

  it('拒绝已覆盖出生字段且没有独立观察时刻的旧细运请求', async () => {
    const response = await postZiweiTransit(new Request('http://localhost/api/ziwei/transit', {
      method: 'POST',
      body: JSON.stringify({ ...birthInfo, scope: 'liushi', year: 2026, month: 8, day: 13, hour: 9, minute: 30 }),
    }));
    expect(response.status).toBe(400);
  });

  it.each([
    { targetMonth: 2, targetDay: 30 },
    { targetHour: 24 },
    { targetMinute: '30' },
    { targetMinute: null },
  ])('拒绝损坏的细运观察日期或时刻：%j', async fields => {
    const response = await postZiweiTransit(new Request('http://localhost/api/ziwei/transit', {
      method: 'POST',
      body: JSON.stringify({
        ...birthInfo, scope: 'liuri',
        targetYear: 2026, targetMonth: 8, targetDay: 13, targetHour: 9, targetMinute: 30,
        ...fields,
      }),
    }));
    expect(response.status).toBe(400);
  });

  it('接受精确日期定位的流年层', async () => {
    const response = await postZiweiTransit(new Request('http://localhost/api/ziwei/transit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...birthInfo,
        scope: 'liunian',
        targetYear: 2026,
        targetMonth: 2,
        targetDay: 16,
        targetHour: 9,
        targetMinute: 30,
      }),
    }));
    const layer = await response.json() as ZiweiTransitLayer;

    expect(response.status).toBe(200);
    expect(layer).toMatchObject({
      key: 'liunian:2026-02-16:09:30',
      heavenlyStem: '乙',
      earthlyBranch: '巳',
    });
  });
});
