/**
 * 古籍原典查询库 — 类型定义
 *
 * 设计：所有古籍以 JSON 静态数据打包到代码（公版无版权风险）
 * Next.js 启动时一次性加载到内存，零 DB 依赖
 */

export type ClassicTextType = '原文短摘' | '编校摘要';

export interface Paragraph {
  /** 段落唯一 id（用于锚点跳转） */
  id: string;
  /** 段落序号（章节内） */
  idx: number;
  /** 段落原文（古文） */
  text: string;
  /** 原文短摘与现代编校必须明确区分；未填时继承书目默认值 */
  textType?: ClassicTextType;
  /** 可核对的外部篇目入口 */
  sourceUrl?: string;
  /** 使用与解释边界 */
  boundary?: string;
  /** 现代翻译（可选，未来填充） */
  translation?: string;
  /** 倪师注解（可选，标注来源） */
  niNote?: string;
}

export interface Chapter {
  /** 章节标题（如"卷一"、"总论篇"）*/
  title: string;
  /** 章节副标题/简介（可选）*/
  subtitle?: string;
  paragraphs: Paragraph[];
}

export interface Book {
  /** 书名 */
  title: string;
  /** 书 slug（URL 用，如 'guisuifu'）*/
  slug: string;
  /** 朝代 */
  dynasty: string;
  /** 作者（多人或不详时填"不详"或多人）*/
  author: string;
  /** 简介 */
  intro: string;
  /** 总字数（粗略）*/
  wordCount: number;
  /** 本地条目的默认文本类型 */
  contentStatus: ClassicTextType;
  /** 版本或整理状态 */
  edition: string;
  /** 可核对的底本/校录入口 */
  sourceUrl: string;
  /** 版本可靠性说明 */
  reliability: string;
  chapters: Chapter[];
}

export interface SearchHit {
  bookSlug: string;
  bookTitle: string;
  chapterTitle: string;
  paragraphId: string;
  /** 高亮片段（含 <mark> 标签） */
  snippet: string;
  /** 原文 */
  text: string;
  textType: ClassicTextType;
  sourceUrl: string;
  boundary?: string;
}
