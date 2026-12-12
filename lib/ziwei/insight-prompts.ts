import type { Palace, Star, ZiweiChart } from './types';
import { BRANCHES } from './constants';

export interface ZiweiInsightDraft {
  readonly label: string;
  readonly prompt: string;
  readonly focusBranch?: number;
}

export interface ZiweiSelectedStar {
  readonly star: Star;
  readonly palace: Palace;
}

export interface ZiweiSelectedSiHua {
  readonly starName: string;
  readonly siHua: string;
  readonly view: string;
}

export const ZIWEI_TOPIC_PROMPTS = {
  overview: '这张盘最值得先理解的特点是什么？能用一个日常场景解释命宫与相关宫位怎么一起看吗？',
  love: '感情中，我可以从哪一种沟通习惯开始观察？请结合夫妻宫说明，也说说哪些事不能替对方推断。',
  career: '从工作分工来看，什么情境可能让我更能发挥？请用官禄宫和一个相关宫位解释，给一个可以验证的小例子。',
  wealth: '关于财务安排，我可以先核对哪种日常习惯？请区分财帛宫的象意和真实的收支情况。',
  health: '我想了解疾厄宫在传统说法里指什么。只谈生活节律和压力，不从命盘推断疾病。',
  personality: '我的性格特点在什么场合可能是优势，换个环境又会有什么不同？请结合命宫举例，不给我贴标签。',
} as const;

const PALACE_ROLES: Record<string, string> = {
  '命宫': '自我表达、性格主轴',
  '兄弟宫': '同辈互动、合作方式',
  '夫妻宫': '关系期待、相处模式',
  '子女宫': '照顾方式、创作与带领',
  '财帛宫': '资源取得、使用方式',
  '疾厄宫': '身心节律、压力反应',
  '迁移宫': '外部环境、移动与适应',
  '交友宫': '社群互动、资源往来',
  '官禄宫': '工作角色、责任表达',
  '田宅宫': '居住、资产与家庭环境',
  '福德宫': '内在节律、恢复方式',
  '父母宫': '父母关系、文书契约',
};

function getViewLabel(viewScope: string | undefined) {
  if (viewScope === 'daxian') return '大限';
  if (viewScope === 'liunian') return '流年';
  if (viewScope === 'liuyue') return '流月';
  if (viewScope === 'liuri') return '流日';
  if (viewScope === 'liushi') return '流时';
  if (viewScope === 'hecan') return '多层合参';
  return '本命';
}

export function buildPalaceInsightDraft(palace: Palace): ZiweiInsightDraft {
  // ChartBoard.name is the active layer. Finer layers may still be in the cache.
  const view = getViewLabel(palace.viewScope);
  const name = palace.name;
  const role = PALACE_ROLES[name.replace(/宫$/, '').replace('仆役', '交友') + '宫'];
  return {
    label: `${view} · ${name}`,
    focusBranch: palace.branch,
    prompt: [
      `我选的是${view}【${name}】（${BRANCHES[palace.branch]}位）。${role ? `从${role}来看，` : ''}这格最值得留意的是什么？`,
      '请以本次盘面同一地支为准，分清本命与所选层。用主星或三方四正联动解释一个具体例子，不把阶段信号说成确定事件。',
    ].join(''),
  };
}

export function buildStarInsightDraft({ star, palace }: ZiweiSelectedStar): ZiweiInsightDraft {
  const view = getViewLabel(palace.viewScope);
  const source = star.scope && star.scope !== 'origin' ? getViewLabel(star.scope) : '本命';
  return {
    label: `${view} · ${palace.name} · ${star.name}`,
    focusBranch: palace.branch,
    prompt: `我选的是${view}【${palace.name}】（${BRANCHES[palace.branch]}位）的${source}星曜【${star.name}】。它在这里怎么理解？请结合本次盘面解释这颗星和同宫星曜的关系，分清生年四化与岁运四化，不补写未计算的自化、飞化。`,
  };
}

export function buildSiHuaInsightDraft(
  chart: ZiweiChart,
  selected: ZiweiSelectedSiHua,
): ZiweiInsightDraft {
  const natal = chart.palaces.find(palace => palace.stars.some(star => star.name === selected.starName));
  const view = getViewLabel(selected.view);
  const subject = `${selected.starName}化${selected.siHua}`;
  const location = natal ? `这颗星在本命【${natal.name}】（${BRANCHES[natal.branch]}位）。` : '';
  return {
    label: `${view} · ${subject}`,
    focusBranch: natal?.branch,
    prompt: `${view}${subject}的【落宫影响】怎么理解？${location}先核对该层是否确有这项四化，再按同一地支区分本命与观察层宫名；若不符请指出，不预测确定事件。`,
  };
}
