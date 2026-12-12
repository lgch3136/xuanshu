'use client';

import { useState } from 'react';
import Link from 'next/link';

interface KnowledgeNavigatorProps {
  stars: Array<{ name: string; slug: string }>;
  topics: Array<{ id: string; label: string }>;
}

export default function KnowledgeNavigator({ stars, topics }: KnowledgeNavigatorProps) {
  const [starSlug, setStarSlug] = useState(stars[0]?.slug ?? 'ziwei');
  const [topicId, setTopicId] = useState(topics[0]?.id ?? 'overview');
  const starName = stars.find(star => star.slug === starSlug)?.name ?? '紫微';
  const topicLabel = topics.find(topic => topic.id === topicId)?.label ?? '总览';

  return (
    <div className="knowledge-navigator" aria-label="直接选择知识专题">
      <label>
        <span>主星</span>
        <select value={starSlug} onChange={event => setStarSlug(event.target.value)}>
          {stars.map(star => <option key={star.slug} value={star.slug}>{star.name}</option>)}
        </select>
      </label>
      <label>
        <span>主题</span>
        <select value={topicId} onChange={event => setTopicId(event.target.value)}>
          {topics.map(topic => <option key={topic.id} value={topic.id}>{topic.label}</option>)}
        </select>
      </label>
      <Link href={`/knowledge/${starSlug}/${topicId}`}>
        查看{starName} · {topicLabel}
      </Link>
    </div>
  );
}
