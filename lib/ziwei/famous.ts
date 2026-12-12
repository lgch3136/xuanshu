/**
 * @deprecated 名人命例已迁移到带来源、精度与时区的 references 数据层。
 * 保留此适配导出，避免旧引用重新引入手写时辰索引。
 */
import { PUBLISHED_REFERENCES, type FamousReference } from '@/lib/references';

export type FamousPerson = FamousReference;
export const FAMOUS_PERSONS = PUBLISHED_REFERENCES;

export function getFamousByCategory(category: FamousReference['categories'][number]) {
  return FAMOUS_PERSONS.filter(person => person.categories.includes(category));
}

export const FAMOUS_CATEGORIES: FamousReference['categories'][number][] = [
  '商业', '文艺', '历史', '体育', '科技',
];
