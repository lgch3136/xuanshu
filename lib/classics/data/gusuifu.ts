import type { Book } from '../types';

const SOURCE_URL = 'https://docs.iztro.com/learn/ancientBook-1';

export const guSuiFu: Book = {
  title: '斗数骨髓赋',
  slug: 'gusuifu',
  dynasty: '传本待考',
  author: '作者不详',
  intro: '从《紫微斗数全书》卷一校录页摘取的短句，逐条标注现代使用边界；只作原典检索入口，不等同完整校勘本。',
  wordCount: 1500,
  contentStatus: '原文短摘',
  edition: 'iztro 社区《紫微斗数全书》卷一校录页，页面标注“校对：知秋”',
  sourceUrl: SOURCE_URL,
  reliability: '公开电子校录，严肃引用仍需与影印本逐字比对',
  chapters: [
    {
      title: '方法总纲',
      subtitle: '先辨层次，不作一例之断',
      paragraphs: [
        {
          id: 'gsf-method-1',
          idx: 1,
          textType: '原文短摘',
          text: '在天则运用无常，在人则命有格局。',
          sourceUrl: SOURCE_URL,
          translation: '星曜组合进入具体人生时仍有变化，命盘呈现的是结构，不是单一路径。',
          boundary: '不能把“格局”理解成已经发生的事件或不可改变的身份。',
        },
        {
          id: 'gsf-method-2',
          idx: 2,
          textType: '原文短摘',
          text: '先明格局，次看众星。',
          sourceUrl: SOURCE_URL,
          translation: '先确认盘面骨架，再逐项看星曜配合。',
          boundary: '格局只是阅读层级之一，仍须核对宫位、庙旺、四化和限运。',
        },
        {
          id: 'gsf-method-3',
          idx: 3,
          textType: '原文短摘',
          text: '祸福不可一途而惟，吉凶不可一例而断。',
          sourceUrl: SOURCE_URL,
          translation: '祸福不能只沿一条线理解，吉凶也不能凭一个例子下结论。',
          boundary: '这是本网站约束单星、单宫和单一古诀断语的核心原则。',
        },
      ],
    },
    {
      title: '宫位合参',
      subtitle: '对宫、三合与根源',
      paragraphs: [
        {
          id: 'gsf-palace-1',
          idx: 1,
          textType: '原文短摘',
          text: '第一先看福德，再三细考迁移，分对宫之体用，定三合之源流。',
          sourceUrl: SOURCE_URL,
          translation: '宫位不能孤立阅读，应把福德、迁移、对宫与三合关系纳入同一结构。',
          boundary: '宫位顺序与权重存在流派差异，本条只用于提醒合参。',
        },
        {
          id: 'gsf-palace-2',
          idx: 2,
          textType: '原文短摘',
          text: '既得根源坚固，须知合局相生。',
          sourceUrl: SOURCE_URL,
          translation: '确认本命根基后，还要继续观察各宫和星曜能否相互承接。',
          boundary: '“相生”不能简化成看到吉星就直接判吉。',
        },
      ],
    },
    {
      title: '格局短句',
      subtitle: '保留原句，同时去除身份宿命化套用',
      paragraphs: [
        {
          id: 'gsf-pattern-1',
          idx: 1,
          textType: '原文短摘',
          text: '七杀破军宜出外，机月同梁作吏人。',
          sourceUrl: SOURCE_URL,
          translation: '传统把前者联系到变动开拓，把后者联系到制度与稳定环境。',
          boundary: '“吏人”等身份来自古代社会语境，不能直接换算为现代职业或职位。',
        },
        {
          id: 'gsf-pattern-2',
          idx: 2,
          textType: '原文短摘',
          text: '七杀朝斗爵禄荣昌，紫府同宫终身福厚。',
          sourceUrl: SOURCE_URL,
          translation: '古诀对七杀朝斗、紫府同宫使用了强烈的褒义评价。',
          boundary: '页面只用它确认格局名称与原句，不据此保证爵禄、财富或人生结果。',
        },
        {
          id: 'gsf-pattern-3',
          idx: 3,
          textType: '原文短摘',
          text: '府相同来会命宫全家食禄。',
          sourceUrl: SOURCE_URL,
          translation: '古诀把天府、天相会命视为资源与秩序的组合。',
          boundary: '“食禄”是古代身份语言，只作为传统象意，不是收入预测。',
        },
      ],
    },
  ],
};
