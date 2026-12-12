'use client';

import { AnimatePresence, motion } from 'framer-motion';
import type { Star } from '@/lib/ziwei/types';

interface StarDetailPanelProps {
  star: Star | null;
  palaceName?: string;
  onClose: () => void;
}

interface EditorialIndex {
  keywords: readonly string[];
  summary: string;
}

const STAR_INDEX: Record<string, EditorialIndex> = {
  '紫微': {
    keywords: ['统摄', '秩序', '主导'],
    summary: '传统星性常以统摄与秩序为索引，用来观察宫位主题如何被组织、承担与协调。',
  },
  '天机': {
    keywords: ['机变', '思考', '调度'],
    summary: '传统星性常以机变与思考为索引，用来观察宫位主题中的变化、规划与应对方式。',
  },
  '太阳': {
    keywords: ['公开', '照见', '表达'],
    summary: '传统星性常以公开与表达为索引，用来观察宫位主题的外显程度、投入方式与可见性。',
  },
  '武曲': {
    keywords: ['执行', '取舍', '资源'],
    summary: '传统星性常以执行与资源为索引，用来观察宫位主题中的落实、衡量与取舍。',
  },
  '天同': {
    keywords: ['和缓', '调适', '承受'],
    summary: '传统星性常以和缓与调适为索引，用来观察宫位主题中的接纳、缓冲与舒适需求。',
  },
  '廉贞': {
    keywords: ['边界', '规范', '张力'],
    summary: '传统星性常以边界与张力为索引，用来观察宫位主题中的规则、欲求与自我约束。',
  },
  '天府': {
    keywords: ['承载', '保管', '稳定'],
    summary: '传统星性常以承载与保管为索引，用来观察宫位主题中的储备、维持与调配。',
  },
  '太阴': {
    keywords: ['内收', '细察', '积累'],
    summary: '传统星性常以内收与细察为索引，用来观察宫位主题中的感受、沉淀与内在衡量。',
  },
  '贪狼': {
    keywords: ['欲求', '交往', '多样'],
    summary: '传统星性常以欲求与多样性为索引，用来观察宫位主题中的兴趣、互动与选择扩张。',
  },
  '巨门': {
    keywords: ['辨析', '言语', '疑问'],
    summary: '传统星性常以辨析与言语为索引，用来观察宫位主题中的讨论、质疑与信息边界。',
  },
  '天相': {
    keywords: ['协作', '程序', '辅佐'],
    summary: '传统星性常以协作与程序为索引，用来观察宫位主题中的配合、分工与规则维护。',
  },
  '天梁': {
    keywords: ['保护', '原则', '承担'],
    summary: '传统星性常以保护与原则为索引，用来观察宫位主题中的照应、责任与尺度。',
  },
  '七杀': {
    keywords: ['决断', '压力', '开拓'],
    summary: '传统星性常以决断与压力为索引，用来观察宫位主题中的突破、取舍与行动强度。',
  },
  '破军': {
    keywords: ['变化', '拆解', '重组'],
    summary: '传统星性常以变化与重组为索引，用来观察宫位主题中的更新、转换与结构调整。',
  },
  '文昌': {
    keywords: ['文书', '规范', '表达'],
    summary: '传统星性常以文书与规范表达为索引，需结合所在宫位及同会星曜判断其具体作用。',
  },
  '文曲': {
    keywords: ['修辞', '感受', '表达'],
    summary: '传统星性常以修辞与感受表达为索引，需结合所在宫位及同会星曜判断其具体作用。',
  },
  '左辅': {
    keywords: ['协作', '支持', '补位'],
    summary: '传统星性常以协作与支持为索引，是否形成助力仍要看主星、宫位与会照结构。',
  },
  '右弼': {
    keywords: ['协作', '支持', '补位'],
    summary: '传统星性常以协作与支持为索引，是否形成助力仍要看主星、宫位与会照结构。',
  },
  '天魁': {
    keywords: ['提携', '转机', '连接'],
    summary: '传统星性常以提携与资源连接为索引，不按性别预设其来源，也不单独视为结果。',
  },
  '天钺': {
    keywords: ['提携', '转机', '连接'],
    summary: '传统星性常以提携与资源连接为索引，不按性别预设其来源，也不单独视为结果。',
  },
  '禄存': {
    keywords: ['保存', '积累', '资源'],
    summary: '传统星性常以保存与积累为索引，需结合宫位、四化及空劫等组合观察资源状态。',
  },
  '天马': {
    keywords: ['移动', '迁转', '节奏'],
    summary: '传统星性常以移动与迁转为索引，需结合宫位和同会星曜区分变化发生的层面。',
  },
  '地空': {
    keywords: ['抽离', '空缺', '重估'],
    summary: '传统星性常以抽离与空缺为索引，用来提示重新界定宫位主题，不等同于必然损失。',
  },
  '地劫': {
    keywords: ['减损', '断点', '重估'],
    summary: '传统星性常以减损与断点为索引，用来提示重新评估投入，不等同于必然事件。',
  },
  '火星': {
    keywords: ['急促', '张力', '反应'],
    summary: '传统星性常以急促与显性张力为索引，具体表现须由宫位及同会组合共同限定。',
  },
  '铃星': {
    keywords: ['持续', '张力', '敏感'],
    summary: '传统星性常以持续张力与敏感为索引，具体表现须由宫位及同会组合共同限定。',
  },
  '擎羊': {
    keywords: ['阻隔', '碰撞', '压力'],
    summary: '传统星性常以阻隔与直接压力为索引，不据此推定伤病、事故或其他具体结果。',
  },
  '陀罗': {
    keywords: ['延宕', '反复', '牵制'],
    summary: '传统星性常以延宕与牵制为索引，不据此推定某项事务必然受阻或失败。',
  },
};

const TYPE_INDEX: Record<Star['type'], EditorialIndex> = {
  major: {
    keywords: ['核心主题', '结构主轴'],
    summary: '主星用于标记宫位的核心星性，必须放回宫位、庙旺、四化与会照结构中理解。',
  },
  lucky: {
    keywords: ['辅助条件', '结构补充'],
    summary: '辅星用于补充主星与宫位的解释条件，其作用取决于组合，不单独等同于吉利结果。',
  },
  sha: {
    keywords: ['压力条件', '结构变量'],
    summary: '煞星用于标记压力或阻力条件，其作用取决于组合，不单独等同于具体不利事件。',
  },
  minor: {
    keywords: ['辅助信息', '细节索引'],
    summary: '杂耀用于补充宫位细节，权重通常低于主星、四化及整体会照结构。',
  },
};

const levelConfig: Record<Star['type'], { label: string; color: string }> = {
  major: { label: '主星', color: 'text-cyan-500 border-cyan-500/30 bg-cyan-500/10' },
  lucky: { label: '辅星', color: 'text-sky-400 border-sky-500/30 bg-sky-500/10' },
  sha: { label: '煞星', color: 'text-rose-400 border-rose-500/30 bg-rose-500/10' },
  minor: { label: '杂耀', color: 'text-slate-400 border-slate-500/25 bg-slate-500/10' },
};

const siHuaColors: Record<string, string> = {
  '禄': 'text-teal-500 bg-teal-500/10 border-teal-500/30',
  '权': 'text-sky-500 bg-sky-500/10 border-sky-500/30',
  '科': 'text-cyan-500 bg-cyan-500/10 border-cyan-500/30',
  '忌': 'text-rose-500 bg-rose-500/10 border-rose-500/30',
};

const STUDY_RESOURCES = [
  { label: '十四主星', href: 'https://docs.iztro.com/learn/major-star' },
  { label: '十四辅星', href: 'https://docs.iztro.com/learn/minor-star' },
  { label: '三十七杂耀', href: 'https://docs.iztro.com/learn/adj-star' },
  { label: '四十八神煞', href: 'https://docs.iztro.com/learn/dec-star' },
] as const;

const READING_ORDER = [
  {
    label: '宫位',
    text: '先确认星曜落入哪一宫，以及该宫属于本命还是运限层。',
  },
  {
    label: '庙旺与四化',
    text: '再记录庙、旺、得、利、平、陷及禄权科忌；这些是解释条件，不是独立结论。',
  },
  {
    label: '同宫与三方四正',
    text: '核对同宫、对宫及三合会照的主辅煞组合，观察主题如何彼此支持或牵制。',
  },
  {
    label: '限运',
    text: '最后叠加大限、流年等时间层，区分本命结构与阶段性变化。',
  },
] as const;

function getBrightnessLabel(star: Star) {
  if (star.brightnessLabel) return star.brightnessLabel;
  if (star.brightness === 'bright') return '庙／旺';
  if (star.brightness === 'dim') return '不／陷';
  if (star.brightness === 'normal') return '平或未细分';
  return '未标记';
}

export default function StarDetailPanel({ star, palaceName, onClose }: StarDetailPanelProps) {
  const typeConfig = star ? levelConfig[star.type] : null;
  const editorialIndex = star ? STAR_INDEX[star.name] ?? TYPE_INDEX[star.type] : null;

  return (
    <AnimatePresence>
      {star && typeConfig && editorialIndex && (
        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 20 }}
          transition={{ duration: 0.2 }}
          className="card-glass rounded-xl overflow-hidden"
        >
          <div
            className="flex items-center justify-between px-4 py-3"
            style={{ borderBottom: '1px solid var(--t-border)' }}
          >
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate text-xl font-bold" style={{ color: 'var(--t-gold)' }}>
                {star.name}
              </span>
              <span className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] ${typeConfig.color}`}>
                {typeConfig.label}
              </span>
              {star.siHua && (
                <span
                  className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${siHuaColors[star.siHua] || ''}`}
                >
                  化{star.siHua}
                </span>
              )}
            </div>
            <button
              type="button"
              aria-label="关闭星曜详情"
              onClick={onClose}
              className="shrink-0 text-lg leading-none transition-colors"
              style={{ color: 'var(--t-faint)' }}
            >
              ×
            </button>
          </div>

          <div className="max-h-[560px] space-y-4 overflow-y-auto p-4">
            <section>
              <div className="mb-1.5 text-[10px] tracking-widest" style={{ color: 'var(--t-faint)' }}>
                当前盘面事实
              </div>
              <div className="flex flex-wrap gap-1.5">
                <span
                  className="rounded-full px-2 py-1 text-[10px]"
                  style={{ border: '1px solid var(--t-border)', color: 'var(--t-text2)' }}
                >
                  类型 · {typeConfig.label}
                </span>
                <span
                  className="rounded-full px-2 py-1 text-[10px]"
                  style={{ border: '1px solid var(--t-border)', color: 'var(--t-text2)' }}
                >
                  宫位 · {palaceName || '未提供'}
                </span>
                <span
                  className="rounded-full px-2 py-1 text-[10px]"
                  style={{
                    border: '1px solid var(--t-border)',
                    color:
                      star.brightness === 'bright'
                        ? 'var(--t-accent)'
                        : star.brightness === 'dim'
                          ? '#8f3f50'
                          : 'var(--t-text2)',
                  }}
                >
                  庙旺 · {getBrightnessLabel(star)}
                </span>
                <span
                  className="rounded-full px-2 py-1 text-[10px]"
                  style={{ border: '1px solid var(--t-border)', color: 'var(--t-text2)' }}
                >
                  四化 · {star.siHua ? `化${star.siHua}` : '未标记'}
                </span>
              </div>
            </section>

            <section>
              <div className="mb-1.5 flex items-center gap-2 text-[10px] tracking-widest" style={{ color: 'var(--t-faint)' }}>
                <span>星性索引</span>
                <span
                  className="rounded-full border px-1.5 py-0.5 tracking-normal"
                  style={{ borderColor: 'var(--t-border)', color: 'var(--t-text2)' }}
                >
                  本地编校 · 非古籍原文
                </span>
              </div>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {editorialIndex.keywords.map(keyword => (
                  <span
                    key={keyword}
                    className="rounded-full px-2 py-0.5 text-[11px]"
                    style={{
                      color: 'var(--t-accent)',
                      border: '1px solid rgba(47,113,136,0.22)',
                      background: 'rgba(130,200,220,0.08)',
                    }}
                  >
                    {keyword}
                  </span>
                ))}
              </div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--t-text2)' }}>
                {editorialIndex.summary}
              </p>
            </section>

            {star.type === 'major' && (
              <section
                className="rounded-xl p-3"
                style={{
                  background: 'rgba(130,200,220,0.06)',
                  border: '1px solid rgba(47,113,136,0.16)',
                }}
              >
                <div className="mb-1.5 text-[10px] tracking-widest" style={{ color: 'var(--t-gold)', opacity: 0.7 }}>
                  《太微赋》校录短摘
                </div>
                <blockquote className="text-[11px] leading-relaxed" style={{ color: 'var(--t-gold)', opacity: 0.82 }}>
                  “祸福不可一途而惟，吉凶不可一例而断。”
                </blockquote>
                <div className="mt-2 text-[10px] leading-relaxed" style={{ color: 'var(--t-faint)' }}>
                  <a
                    href="https://docs.iztro.com/learn/ancientBook-1"
                    target="_blank"
                    rel="noreferrer"
                    className="transition-colors hover:underline"
                    style={{ color: 'var(--t-accent)' }}
                  >
                    卷一《太微赋》校对页
                  </a>
                  <span> · 此句提示不能按单星、单宫机械下断，不作为该星的单独断语。</span>
                </div>
              </section>
            )}

            <section>
              <div className="mb-1.5 flex items-center gap-1.5 text-[10px] tracking-widest" style={{ color: 'var(--t-faint)' }}>
                <span className="inline-block h-px w-3" style={{ background: 'var(--t-border-acc)' }} />
                专业合参次序
                <span className="inline-block h-px w-3" style={{ background: 'var(--t-border-acc)' }} />
              </div>
              <ol style={{ borderTop: '1px solid var(--t-border)' }}>
                {READING_ORDER.map((item, index) => (
                  <li
                    key={item.label}
                    className="grid grid-cols-[24px_1fr] gap-2 py-2.5"
                    style={{ borderBottom: '1px solid var(--t-border)' }}
                  >
                    <span
                      className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-medium"
                      style={{ color: 'var(--t-accent)', background: 'rgba(130,200,220,0.08)' }}
                    >
                      {index + 1}
                    </span>
                    <div>
                      <div className="mb-0.5 text-[11px] font-medium" style={{ color: 'var(--t-text)' }}>
                        {item.label}
                      </div>
                      <p className="text-[11px] leading-relaxed" style={{ color: 'var(--t-text2)' }}>
                        {item.text}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            <section
              className="border-l-2 py-1 pl-3"
              style={{ borderColor: 'rgba(248,113,113,0.35)' }}
            >
              <div className="mb-1 text-[10px] tracking-widest" style={{ color: 'var(--t-faint)' }}>
                研习边界
              </div>
              <p className="text-[11px] leading-relaxed" style={{ color: 'var(--t-text2)' }}>
                单颗星曜不能独立判断事业、财富、关系或健康。本面板仅提供传统星性索引，不构成医疗诊断、现实决策建议或宿命结论。
              </p>
            </section>

            <section>
              <div className="mb-1.5 text-[10px] tracking-widest" style={{ color: 'var(--t-faint)' }}>
                排盘库研习资料
              </div>
              <div className="flex flex-wrap gap-1.5">
                {STUDY_RESOURCES.map(resource => (
                  <a
                    key={resource.href}
                    href={resource.href}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-full px-2 py-1 text-[10px] transition-colors hover:underline"
                    style={{ border: '1px solid var(--t-border)', color: 'var(--t-accent)' }}
                  >
                    {resource.label}
                  </a>
                ))}
              </div>
              <p className="mt-1.5 text-[10px] leading-relaxed" style={{ color: 'var(--t-faint)' }}>
                以上链接为 iztro 排盘库知识页，不标作古籍原文。
              </p>
            </section>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
