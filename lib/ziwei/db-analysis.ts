export type TopicKey =
  | 'overview'
  | 'personality'
  | 'love'
  | 'career'
  | 'wealth'
  | 'health'
  | 'family'
  | 'children'
  | 'move'
  | 'friends'
  | 'home'
  | 'spirit'
  | 'parents';

export const TOPIC_LABEL: Record<TopicKey, string> = {
  overview: '命格总览',
  personality: '性格',
  love: '感情婚姻',
  career: '事业',
  wealth: '财运',
  health: '健康',
  family: '兄弟合伙',
  children: '子女',
  move: '迁移',
  friends: '交友',
  home: '田宅',
  spirit: '福德',
  parents: '父母',
};

export const TOPIC_PALACE_NAME: Record<TopicKey, string> = {
  overview: '命',
  personality: '命',
  love: '夫妻',
  career: '官禄',
  wealth: '财帛',
  health: '疾厄',
  family: '兄弟',
  children: '子女',
  move: '迁移',
  friends: '交友',
  home: '田宅',
  spirit: '福德',
  parents: '父母',
};

const STAR_BRIEF: Record<string, string> = {
  '紫微': '紫微以统摄、秩序与承担为传统星性索引。',
  '天机': '天机主机巧谋略，善变通，宜策划、技术与辅佐之职。',
  '太阳': '太阳主光明名誉，宜公职、传播、教育与公开事务。',
  '武曲': '武曲以执行、资源与取舍为传统星性索引。',
  '天同': '天同以和缓、调适与体验为传统星性索引。',
  '廉贞': '廉贞以边界、规范与张力为传统星性索引。',
  '天府': '天府为库星，主守成、资源、组织与稳定掌管。',
  '太阴': '太阴主田宅、细腻与积蓄，喜夜生庙旺而忌化忌。',
  '贪狼': '贪狼主欲望、才艺、社交与开创，桃花酒色财气皆在其中。',
  '巨门': '巨门主口舌、暗曜、辩才与是非，宜以表达专业化解。',
  '天相': '天相为印星，主辅佐、制度、公正与协调。',
  '天梁': '天梁为荫星，主长辈、庇护、法律、医药与逢凶化吉。',
  '七杀': '七杀为将星，刚烈果断，宜竞争、军警、创业与破局。',
  '破军': '破军以变化、拆解与重组为传统星性索引。',
};

function section(star: string, palace: string, topic: string) {
  const brief = STAR_BRIEF[star];
  return `**【一句话定调】**
${star}入${palace}宫，${topic}要从“${brief}”这条星性出发，再合三方四正与四化判断。

**【结构说明】**
${brief}同会辅曜、煞曜或四化时，只表示解释条件发生变化。研读不可只看单星，必须回到宫位、对宫、三合、庙旺与限运层级。

**【命盘依据】**
本条为本地知识库的结构化底稿，适合与实际命盘的宫位主星、四化、庙旺利陷、空宫借星、格局识别结果合参。

**【资料身份与复核】**
本条是玄枢本地编校摘要，不是古籍原文或特定老师原话。可在资料库检索“${star}”“${palace}宫”“化禄”“化忌”，并按每条标注的版本状态与来源入口核对。`;
}

const TOPIC_FIELD: Record<TopicKey, string> = {
  overview: 'mingGong',
  personality: 'personality',
  love: 'fuQi',
  career: 'guanLu',
  wealth: 'caiBo',
  health: 'jiE',
  family: 'xiongDi',
  children: 'ziNv',
  move: 'qianYi',
  friends: 'jiaoYou',
  home: 'tianZhai',
  spirit: 'fuDe',
  parents: 'fuMu',
};

interface StarDbEntry {
  mingGong: string;
  personality: string;
  xiongDi?: string;
  fuQi: string;
  ziNv?: string;
  caiBo: string;
  jiE: string;
  qianYi?: string;
  jiaoYou?: string;
  guanLu: string;
  tianZhai?: string;
  fuDe?: string;
  fuMu?: string;
}

const STARS = Object.keys(STAR_BRIEF);

export const STAR_DB: Record<string, StarDbEntry> = Object.fromEntries(
  STARS.map(star => [
    star,
    Object.fromEntries(
      (Object.keys(TOPIC_LABEL) as TopicKey[]).map(topic => [
        TOPIC_FIELD[topic],
        section(star, TOPIC_PALACE_NAME[topic], TOPIC_LABEL[topic]),
      ]),
    ) as unknown as StarDbEntry,
  ]),
);
