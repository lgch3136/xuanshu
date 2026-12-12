import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { generateBaziChart } from '../lib/bazi/algorithm';
import { ALL_BOOKS, searchClassics } from '../lib/classics';
import { generateChart, mapStarType } from '../lib/ziwei/algorithm';
import { STAR_DESCRIPTIONS } from '../lib/ziwei/constants';
import { detectPatterns } from '../lib/ziwei/patterns';
import {
  generateLiunianTransitLayer, generateLiuyueTransitLayer, generateLiuriTransitLayer, generateLiushiTransitLayer,
} from '../lib/ziwei/transit';
import { getShanghaiDateParts } from '../lib/shared/shanghai-date';

// The shared runner preserves JSX. Compile this server page in memory, as in the other page tests.
function renderMethodologyPage() {
  const file = new URL('../app/methodology/page.tsx', import.meta.url);
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    fileName: file.pathname,
    compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS },
  });
  const exports: { default?: () => React.ReactElement } = {};
  runInNewContext(outputText, {
    React, exports,
    require(name: string) {
      if (name !== 'next/link') throw new Error(`Unexpected page import: ${name}`);
      return { default: 'a' };
    },
  });
  return renderToStaticMarkup(React.createElement(exports.default!));
}

afterEach(() => {
  vi.useRealTimers();
});

describe('professional methodology boundaries', () => {
  const birth = { year: 1990, month: 5, day: 18, hour: 5, clockHour: 10, clockMinute: 0, gender: 'male' as const };
  const html = renderMethodologyPage();

  it('explains the two year boundaries with a reproducible observation', () => {
    const moment = { year: 2024, month: 2, day: 4, hour: 17, minute: 0 };
    const bazi = generateBaziChart({
      ...birth, targetYear: moment.year, targetMonth: moment.month, targetDay: moment.day,
      targetHour: moment.hour, targetMinute: moment.minute,
    });
    const ziwei = generateLiunianTransitLayer(birth, moment);
    const nextYear = generateLiunianTransitLayer(birth, { ...moment, day: 10, hour: 0 });
    expect(bazi.luck.currentAnnual?.ganZhi).toBe('甲辰');
    expect(ziwei.heavenlyStem + ziwei.earthlyBranch).toBe('癸卯');
    expect(nextYear.heavenlyStem + nextYear.earthlyBranch).toBe('甲辰');

    expect(html).toContain('2024 年 2 月 4 日 17:00');
    expect(html).toContain('八字流年为甲辰');
    expect(html).toContain('紫微流年仍是癸卯');
    expect(html).toContain('2 月 10 日正月初一');
  });

  it('advances only day and hour at late Zi on the eve of Lunar New Year', () => {
    const eve = { year: 2024, month: 2, day: 9, hour: 23, minute: 30 };
    const next = { ...eve, day: 10, hour: 0, minute: 0 };
    for (const layer of [generateLiuriTransitLayer, generateLiushiTransitLayer]) {
      const late = layer(birth, eve);
      const early = layer(birth, next);
      expect(late.dayAnchorDate).toBe('2024-02-10');
      expect(late.solarDate).toBe('2024-02-09');
      expect(late.palaceBranch).toBe(early.palaceBranch);
      expect(late.siHua).toEqual(early.siHua);
      expect(late.nominalAge).toBe(34);
      expect(early.nominalAge).toBe(35);
    }
    expect(generateLiuyueTransitLayer(birth, eve).earthlyBranch).toBe('丑');
    expect(generateLiuyueTransitLayer(birth, next).earthlyBranch).toBe('寅');
    expect(generateLiunianTransitLayer(birth, eve).earthlyBranch).toBe('卯');
  });

  it('keeps timing scopes, uncertainty, limits and navigation visible on the public page', () => {
    expect(html).toContain('合参大限、流年、流月、流日、流时');
    expect(html).not.toContain('小限、流月流日流时');
    for (const phrase of [
      '次日早子时', '早子时占位', '正午暂排', '十二节', '23:00 换日', '交运日期',
      '地方平太阳时', '未计均时差', '不等于喜用', '完整旺衰', '原文短摘', '编校摘要', '本地回退',
    ]) expect(html).toContain(phrase);
    for (const path of ['/', '/library', '/privacy', '/terms']) expect(html).toContain(`href="${path}"`);
  });

  it('keeps every Ziwei library item tied to a text identity and source', () => {
    for (const book of ALL_BOOKS) {
      expect(book.sourceUrl).toMatch(/^https:\/\//);
      expect(book.edition).toBeTruthy();
      expect(book.reliability).toBeTruthy();
      for (const chapter of book.chapters) {
        for (const paragraph of chapter.paragraphs) {
          expect(paragraph.textType ?? book.contentStatus).toMatch(/原文短摘|编校摘要/);
          expect(paragraph.sourceUrl ?? book.sourceUrl).toMatch(/^https:\/\//);
        }
      }
    }

    const summaryBook = ALL_BOOKS.find(book => book.slug === 'quanshu');
    const excerptBook = ALL_BOOKS.find(book => book.slug === 'gusuifu');
    expect(summaryBook?.contentStatus).toBe('编校摘要');
    expect(excerptBook?.contentStatus).toBe('原文短摘');
    expect(searchClassics('紫微', 20).every(hit => Boolean(hit.textType && hit.sourceUrl))).toBe(true);
  });

  it('returns only bounded combination indexes, not personalized disaster claims', () => {
    const chart = generateChart({
      year: 1987, month: 7, day: 10, hour: 8, gender: 'male',
    });
    const patterns = detectPatterns(chart);
    const visibleText = patterns.map(pattern => [
      pattern.description,
      pattern.boundary,
      pattern.source,
    ].join(' ')).join(' ');

    expect(patterns.length).toBeGreaterThan(0);
    expect(patterns.every(pattern => pattern.level === 'neutral')).toBe(true);
    expect(patterns.every(pattern => Boolean(pattern.kind && pattern.sourceStatus && pattern.sourceUrl && pattern.boundary))).toBe(true);
    expect(visibleText).not.toMatch(/血光|手术|死亡|夭折|牢狱|必离|大富大贵|生离死别/);
    expect(detectPatterns(generateChart({
      year: 1987, month: 7, day: 10, hour: 0, gender: 'male', unknownTime: true,
    }))).toEqual([]);
  });

  it('does not classify solitary or romance markers as lucky stars', () => {
    expect(mapStarType('孤辰', 'flower')).toBe('minor');
    expect(mapStarType('寡宿', 'flower')).toBe('minor');
    expect(mapStarType('红鸾', 'flower')).toBe('minor');
    expect(mapStarType('天喜', 'flower')).toBe('minor');
    expect(Object.values(STAR_DESCRIPTIONS).map(item => `${item.keywords}${item.nature}`).join('')).not.toMatch(/孤克|凶星|大富|贵|漂亮/);
  });

  it('switches Ziwei nominal age at Lunar New Year and rejects pre-birth flow years', () => {
    const birthInfo = { year: 1987, month: 7, day: 10, hour: 8, gender: 'male' as const };
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2020-01-24T12:00:00+08:00'));
    expect(generateChart(birthInfo).currentAge).toBe(33);
    vi.setSystemTime(new Date('2020-01-25T12:00:00+08:00'));
    expect(generateChart(birthInfo).currentAge).toBe(34);
    expect(() => generateLiunianTransitLayer(birthInfo, 1986)).toThrow('流年超出支持范围');
  });

  it('uses Asia Shanghai for default observation dates', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-12T16:30:00Z'));
    expect(getShanghaiDateParts()).toEqual({ year: 2026, month: 7, day: 13 });
  });
});
