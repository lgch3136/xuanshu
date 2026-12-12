import { describe, expect, it } from 'vitest';
import { generateBaziChart } from '@/lib/bazi/algorithm';
import {
  getAllBaziClassicPassages,
  getAllBaziClassicSources,
  getBaziClassicEntries,
  searchBaziClassicLibrary,
  searchBaziClassicPassages,
} from '@/lib/bazi/classics';
import { ALL_BOOKS, getParagraphById, searchClassics, TOTAL_PARAGRAPHS } from '@/lib/classics';

describe('local classic lookup and citation fidelity', () => {
  it('finds every collection and chapter without changing the source or text type', () => {
    const ids = new Set<string>();
    for (const book of ALL_BOOKS) {
      const hits = searchClassics(`《${book.title}》`, TOTAL_PARAGRAPHS);
      expect(hits).toHaveLength(book.chapters.flatMap(c => c.paragraphs).length);
      for (const hit of hits) {
        const original = getParagraphById(hit.paragraphId)!;
        expect(hit.bookTitle).toBe(book.title);
        expect(hit.text).toBe(original.paragraph.text);
        expect(hit.textType).toBe(original.paragraph.textType ?? book.contentStatus);
        expect(hit.sourceUrl).toBe(original.paragraph.sourceUrl ?? book.sourceUrl);
        ids.add(hit.paragraphId);
      }
      for (const chapter of book.chapters) {
        const found = searchClassics(`《${book.title}》${chapter.title}`);
        expect(found.some(hit => hit.chapterTitle === chapter.title)).toBe(true);
      }
    }
    expect(ids.size).toBe(TOTAL_PARAGRAPHS);
  });

  it('matches common variants and distinguishes translation hits from original wording', () => {
    const [hit] = searchClassics('《鬥數骨髓賦》七殺朝鬥');
    expect(hit).toMatchObject({ paragraphId: 'gsf-pattern-2', textType: '原文短摘' });
    expect(hit.snippet).toContain('<mark>七杀朝斗</mark>');
    const [translation] = searchClassics('命盘呈现的是结构');
    expect(translation.snippet).toContain('白话：');
    expect(translation.text).not.toContain('命盘呈现的是结构');
    expect(searchClassics('紫微 天府').length).toBeGreaterThan(0);
    expect(searchClassics('《未收录的紫微斗数全书》 紫微')).toEqual([]);
    expect(searchClassics('紫微', 0)).toEqual([]);
  });

  it('puts every exact card first in the library and on known and unknown time charts', () => {
    const charts = [true, false].map(unknownTime => generateBaziChart({
      year: 1994, month: 5, day: 18, gender: 'male', hour: 5, unknownTime, targetYear: 2026,
    }));
    for (const card of getAllBaziClassicPassages()) {
      expect(searchBaziClassicLibrary(card.title, 1)).toEqual([card]);
      for (const chart of charts) {
        expect(searchBaziClassicPassages(card.title, chart, 1)).toEqual([card]);
        expect(searchBaziClassicPassages(card.excerpt, chart, 1)).toEqual([card]);
      }
    }
    for (const source of getAllBaziClassicSources()) {
      const byEdition = searchBaziClassicLibrary(`《${source.canonicalTitle}》`);
      expect(byEdition.length).toBeGreaterThan(0);
      expect(byEdition.every(card => card.source === source.source)).toBe(true);
    }
  });

  it('does not pass off context, placeholder hours or other books as hits', () => {
    const chart = generateBaziChart({ year: 1990, month: 5, day: 18, hour: 0, gender: 'female', unknownTime: true });
    const withoutTime = { ...chart, pillars: chart.pillars.slice(0, 3) };
    for (const q of ['病药', '调候', '五行 气势', '流年 大运 岁运', '财官 正财']) {
      expect(searchBaziClassicPassages(q, chart)).toEqual(searchBaziClassicPassages(q, withoutTime));
    }
    expect(searchBaziClassicPassages('《神峰通考》病藥', chart).map(p => p.id)).toEqual(['shenfeng-remedy-original']);
    expect(searchBaziClassicPassages('完全不存在的资料词', chart)).toEqual([]);
    expect(searchBaziClassicPassages('《未收录古籍》 月令', chart)).toEqual([]);
    expect(getBaziClassicEntries('《未收录古籍》 月令', chart)).toEqual([]);
    expect(searchBaziClassicPassages('调候', chart).some(p => p.exampleFor)).toBe(false);
    expect(searchBaziClassicPassages('流年 大运 岁运', chart, 3).some(p => p.id.startsWith('sanming-timing'))).toBe(true);
    expect(searchBaziClassicPassages('财官 正财', chart, 3).some(p => p.keywords.includes('正财'))).toBe(true);
  });
});
