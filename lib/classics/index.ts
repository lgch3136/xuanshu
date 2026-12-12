/**
 * 古籍原典查询库 — 入口
 *
 * 加载所有古籍数据 + 提供查询/搜索 API
 * 数据为 JSON 静态打包，零 DB 依赖、零网络请求
 */

import type { Book, Paragraph, SearchHit } from './types';
import { classicKey, classicQuery } from './query';
import { guSuiFu } from './data/gusuifu';
import { ziWeiQuanJi } from './data/quanji';
import { ziWeiQuanShu } from './data/quanshu';

/** 所有已收录古籍 */
export const ALL_BOOKS: Book[] = [
  guSuiFu,
  ziWeiQuanJi,
  ziWeiQuanShu,
];

/** 总段落数（用于首页统计） */
export const TOTAL_PARAGRAPHS = ALL_BOOKS.reduce(
  (sum, b) => sum + b.chapters.reduce((s, c) => s + c.paragraphs.length, 0),
  0,
);

/** 按 slug 取书 */
export function getBookBySlug(slug: string): Book | null {
  return ALL_BOOKS.find(b => b.slug === slug) ?? null;
}

/** 按章节序号取章节 */
export function getChapter(bookSlug: string, chapterIdx: number) {
  const book = getBookBySlug(bookSlug);
  if (!book) return null;
  const chapter = book.chapters[chapterIdx];
  if (!chapter) return null;
  return { book, chapter, chapterIdx };
}

/** 按段落 id 取段落（含书与章节信息）*/
export function getParagraphById(id: string) {
  for (const book of ALL_BOOKS) {
    for (let i = 0; i < book.chapters.length; i++) {
      const ch = book.chapters[i];
      const p = ch.paragraphs.find(p => p.id === id);
      if (p) {
        return { book, chapter: ch, chapterIdx: i, paragraph: p };
      }
    }
  }
  return null;
}

/** Search the original and its metadata separately so a title or translation isn't quoted as original text. */
export function searchClassics(query: string, limit = 30): SearchHit[] {
  const { terms, books } = classicQuery(query, ALL_BOOKS.map(book => book.title));
  if ((!terms.length && !books.size) || limit <= 0) return [];

  const hits: Array<{ score: number; hit: SearchHit }> = [];
  for (const book of ALL_BOOKS) {
    if (books.size && !books.has(book.title)) continue;
    for (const chapter of book.chapters) {
      for (const p of chapter.paragraphs) {
        const body = classicKey(p.text);
        const heading = classicKey(chapter.title);
        const translation = classicKey(p.translation ?? '');
        if (!terms.every(term => body.includes(term) || heading.includes(term) || translation.includes(term))) continue;
        const direct = terms.filter(term => body.includes(term));
        const headingTerm = terms.find(term => heading.includes(term));
        const translated = terms.find(term => translation.includes(term));
        const score = direct.length * 4 + (headingTerm ? 2 : 0) + (direct.some(term => body.startsWith(term)) ? 1 : 0);
        const snippet = direct.length ? highlight(p.text, direct[0])
          : translated ? `白话：${highlight(p.translation!, translated)}`
          : headingTerm ? `篇名：${highlight(chapter.title, headingTerm)} · ${escapeHtml(p.text)}`
          : escapeHtml(p.text);
        const textType = p.textType ?? book.contentStatus;
        hits.push({ score, hit: {
          bookSlug: book.slug,
          bookTitle: book.title,
          chapterTitle: chapter.title,
          paragraphId: p.id,
          snippet,
          text: p.text,
          textType,
          sourceUrl: p.sourceUrl ?? book.sourceUrl,
          boundary: p.boundary ?? (textType === '编校摘要' ? `本地编校，非原文。来源为书目入口；${book.reliability}。` : undefined),
        } });
      }
    }
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit).map(item => item.hit);
}

function highlight(original: string, term: string) {
  const idx = classicKey(original).indexOf(term);
  const start = Math.max(0, idx - 40);
  const end = Math.min(original.length, idx + term.length + 40);
  return (start ? '…' : '') + escapeHtml(original.slice(start, idx))
    + `<mark>${escapeHtml(original.slice(idx, idx + term.length))}</mark>`
    + escapeHtml(original.slice(idx + term.length, end)) + (end < original.length ? '…' : '');
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export type { Book, Chapter, ClassicTextType, Paragraph, SearchHit } from './types';
