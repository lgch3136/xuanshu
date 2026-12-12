/**
 * 自动生成 sitemap.xml
 *
 * 包含：
 *  - 主页、起盘页、合盘页
 *  - /library 古籍库（主页 + 3 部古籍 + 章节页）
 *  - /knowledge 知识库（主页 + 14×13 主题页）
 */

import type { MetadataRoute } from 'next';
import { ALL_BOOKS } from '@/lib/classics';
import { getAllBaziClassicSources } from '@/lib/bazi/classics';
import { getAllKnowledgeRoutes } from '@/lib/seo/knowledge';
import { getSiteUrl } from '@/lib/shared/site-url';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = getSiteUrl();
  const lastmod = new Date('2026-07-13');

  const staticPages: MetadataRoute.Sitemap = [
    { url: baseUrl, priority: 1.0, changeFrequency: 'weekly', lastModified: lastmod },
    { url: `${baseUrl}/chart`, priority: 0.95, changeFrequency: 'weekly', lastModified: lastmod },
    { url: `${baseUrl}/heming`, priority: 0.7, changeFrequency: 'weekly', lastModified: lastmod },
    { url: `${baseUrl}/library`, priority: 0.85, changeFrequency: 'weekly', lastModified: lastmod },
    { url: `${baseUrl}/knowledge`, priority: 0.9, changeFrequency: 'weekly', lastModified: lastmod },
    { url: `${baseUrl}/methodology`, priority: 0.8, changeFrequency: 'monthly', lastModified: lastmod },
    { url: `${baseUrl}/references`, priority: 0.75, changeFrequency: 'monthly', lastModified: lastmod },
    { url: `${baseUrl}/terms`, priority: 0.3, changeFrequency: 'monthly', lastModified: lastmod },
    { url: `${baseUrl}/privacy`, priority: 0.3, changeFrequency: 'monthly', lastModified: lastmod },
  ];

  // 古籍页
  const libraryPages: MetadataRoute.Sitemap = ALL_BOOKS.flatMap(book => {
    const bookHome: MetadataRoute.Sitemap[number] = {
      url: `${baseUrl}/library/${book.slug}`,
      priority: 0.75,
      changeFrequency: 'monthly',
      lastModified: lastmod,
    };
    const chapters: MetadataRoute.Sitemap = book.chapters.map((_, i) => ({
      url: `${baseUrl}/library/${book.slug}/${i}`,
      priority: 0.7,
      changeFrequency: 'monthly',
      lastModified: lastmod,
    }));
    return [bookHome, ...chapters];
  });

  const baziLibraryPages: MetadataRoute.Sitemap = getAllBaziClassicSources().map(source => ({
    url: `${baseUrl}/library/bazi/${encodeURIComponent(source.source)}`,
    priority: 0.72,
    changeFrequency: 'monthly',
    lastModified: lastmod,
  }));

  // 知识库 14×13
  const knowledgePages: MetadataRoute.Sitemap = getAllKnowledgeRoutes().map(({ slug, topic }) => ({
    url: `${baseUrl}/knowledge/${slug}/${topic}`,
    priority: 0.7,
    changeFrequency: 'monthly',
    lastModified: lastmod,
  }));

  return [...staticPages, ...libraryPages, ...baziLibraryPages, ...knowledgePages];
}
