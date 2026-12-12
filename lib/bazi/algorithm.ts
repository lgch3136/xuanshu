import { LunarUtil, Solar } from 'lunar-javascript';
import { calcLongitudeAdjustedClock } from '@/lib/ziwei/share';
import { MAX_LIUNIAN_YEAR, MIN_LIUNIAN_YEAR } from '@/lib/ziwei/time-navigation';
import { getShanghaiDateTimeParts } from '@/lib/shared/shanghai-date';
import { estimatedLuckStart } from './certainty';
import type {
  BaziAuxiliaryPillar,
  BaziAnnualFortune,
  BaziBirthInfo,
  BaziChart,
  BaziDaYun,
  BaziHealthReference,
  BaziHiddenStem,
  BaziInsight,
  BaziLuckInfo,
  BaziLuckCurvePoint,
  BaziLuckCurveDomain,
  BaziLuckCurves,
  BaziMethodology,
  BaziMonthlyFortune,
  BaziPillar,
  BaziRelation,
  BaziStructureEvidence,
  BaziTimingNote,
  DayMasterProfile,
  ElementBalance,
  ElementName,
  GanZhiProfile,
  PillarKey,
} from './types';

type SolarWithTime = typeof Solar & {
  fromYmdHms: (year: number, month: number, day: number, hour: number, minute: number, second: number) => {
    getLunar: () => {
      getEightChar: () => unknown;
      getCurrentJie: () => {
        getName: () => string;
        getSolar: () => {
          getHour: () => number;
          getMinute: () => number;
          getSecond: () => number;
          toYmdHms: () => string;
        };
      } | null;
      getYear: () => number;
      getYearInChinese: () => string;
      getMonthInChinese: () => string;
      getDayInChinese: () => string;
    };
  };
};

type EightCharLike = Record<string, (...args: unknown[]) => unknown> & {
  setSect?: (sect: number) => void;
};

type YunLike = {
  getStartYear: () => number;
  getStartMonth: () => number;
  getStartDay: () => number;
  isForward: () => boolean;
  getStartSolar: () => {
    toYmd: () => string;
    getYear: () => number;
    getMonth: () => number;
    getDay: () => number;
  };
  getDaYun: (count?: number) => DaYunLike[];
};

type DaYunLike = {
  getIndex: () => number;
  getGanZhi: () => string;
  getStartYear: () => number;
  getEndYear: () => number;
  getStartAge: () => number;
  getEndAge: () => number;
  getXun: () => string;
  getXunKong: () => string;
};

const ELEMENTS: ElementName[] = ['木', '火', '土', '金', '水'];
const STEM_ELEMENT: Record<string, ElementName> = {
  甲: '木', 乙: '木',
  丙: '火', 丁: '火',
  戊: '土', 己: '土',
  庚: '金', 辛: '金',
  壬: '水', 癸: '水',
};
const BRANCH_ELEMENT: Record<string, ElementName> = {
  寅: '木', 卯: '木',
  巳: '火', 午: '火',
  辰: '土', 戌: '土', 丑: '土', 未: '土',
  申: '金', 酉: '金',
  亥: '水', 子: '水',
};
const STEM_YIN_YANG: Record<string, '阳' | '阴'> = {
  甲: '阳', 丙: '阳', 戊: '阳', 庚: '阳', 壬: '阳',
  乙: '阴', 丁: '阴', 己: '阴', 辛: '阴', 癸: '阴',
};
const ELEMENT_INDEX: Record<ElementName, number> = { 木: 0, 火: 1, 土: 2, 金: 3, 水: 4 };
const RESOURCE_ELEMENT: Record<ElementName, ElementName> = {
  木: '水', 火: '木', 土: '火', 金: '土', 水: '金',
};
const MONTH_BRANCH_SEASON: Record<string, string> = {
  寅: '孟春', 卯: '仲春', 辰: '季春',
  巳: '孟夏', 午: '仲夏', 未: '季夏',
  申: '孟秋', 酉: '仲秋', 戌: '季秋',
  亥: '孟冬', 子: '仲冬', 丑: '季冬',
};
const ELEMENT_COPY: Record<ElementName, { title: string; description: string; useful: string }> = {
  木: {
    title: '生发之木',
    description: '重视成长、规划与持续积累，适合在学习、创造、组织秩序里打开局面。',
    useful: '适合补足学习、表达、长期项目和稳定作息，让想法有根。',
  },
  火: {
    title: '明朗之火',
    description: '反应快、感受强，容易被愿景与热情带动，也需要给情绪留出缓冲。',
    useful: '适合补足曝光、表达、运动和正向反馈，让行动更有温度。',
  },
  土: {
    title: '承载之土',
    description: '看重安全感、责任与可落地的结果，优势在稳定推进和照顾全局。',
    useful: '适合补足节奏、边界、复盘和身体照顾，让承载不变成压力。',
  },
  金: {
    title: '决断之金',
    description: '重视标准、效率与边界，擅长切分问题、建立规则和做取舍。',
    useful: '适合补足规则、工具、财务纪律和清晰沟通，让判断更锋利。',
  },
  水: {
    title: '流动之水',
    description: '敏感、善观察，擅长吸收信息与转换路径，适合在变化中寻找机会。',
    useful: '适合补足休息、研究、迁移和深度交流，让流动不变成消耗。',
  },
};

const MONTH_NAMES = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '冬', '腊'];

const BRANCH_SEQUENCE = '子丑寅卯辰巳午未申酉戌亥';
const STEM_SEQUENCE = '甲乙丙丁戊己庚辛壬癸';

const TEN_GOD_COPY: Record<string, { theme: string; opportunity: string; caution: string }> = {
  比肩: {
    theme: '自我主张、同辈协作与竞争感被看见。',
    opportunity: '适合整理个人边界、建立稳定习惯，也适合把经验沉淀为可复用的方法。',
    caution: '留意固执、硬扛或把所有事都收回自己身上，重大决定仍要看现实信息。',
  },
  劫财: {
    theme: '资源分配、人际牵动与行动冲劲变明显。',
    opportunity: '适合复盘合作规则、预算边界和共同目标，让热度变成有序推进。',
    caution: '留意冲动承诺、情绪性消费或竞争焦虑，不把年份当成冒险许可。',
  },
  食神: {
    theme: '表达、作品、稳定输出与松弛感被带出。',
    opportunity: '适合把想法变成内容、教学、产品或长期练习，用温和节奏换持续性。',
    caution: '留意过度求舒服导致拖延，或者只谈灵感不落地。',
  },
  伤官: {
    theme: '表达锋芒、规则意识和突破旧框架的欲望增强。',
    opportunity: '适合优化流程、提出新方案、训练公开表达，但要把锋芒落到证据上。',
    caution: '留意与权威、制度或伴侣沟通时过度顶撞，先区分事实和情绪。',
  },
  偏财: {
    theme: '外部机会、资源流动和效率意识被激活。',
    opportunity: '适合盘点资源、拓展渠道、提高协作效率，先从现金流和责任边界看起。',
    caution: '涉及金钱只做预算、风险承受力和专业意见自检，不给投资操作指令。',
  },
  正财: {
    theme: '现实责任、稳定收入、秩序和承诺感更受关注。',
    opportunity: '适合整理预算、工作节奏、家庭责任和可持续的资源配置。',
    caution: '留意把安全感完全绑在结果上；金钱事项只做预算和专业意见自检，不给投资操作指令。',
  },
  七杀: {
    theme: '压力、目标、竞争和执行强度上升。',
    opportunity: '适合训练纪律、拆解目标、把压力变成清晰行动表。',
    caution: '留意过度紧绷、强迫推进或被外界评价牵着走，健康法律等问题必须找专业人士。',
  },
  正官: {
    theme: '规则、职责、身份定位和长期秩序被强调。',
    opportunity: '适合建立制度、承担明确角色、修正对外形象和工作流程。',
    caution: '留意过度求稳或害怕出错，关系和职业选择不宜只按命理定夺。',
  },
  偏印: {
    theme: '研究、吸收、转向和独立思考增强。',
    opportunity: '适合学习新系统、做深度整理、从安静处找到新的理解方式。',
    caution: '留意想太多、过度抽离或信息焦虑，要把观察转成可验证的小行动。',
  },
  正印: {
    theme: '支持、学习、资质、保护感和恢复力被强调。',
    opportunity: '适合补基础、找导师资源、做长期学习和身心节律修复。',
    caution: '留意依赖外部认可或只学习不实践，现实安排仍要自己负责。',
  },
  日主: {
    theme: '自我感、身体节奏和核心需求更容易被放大。',
    opportunity: '适合观察真实偏好，重新安排精力和边界。',
    caution: '不宜把个人感受直接等同于外部事实。',
  },
  童限: {
    theme: '起运前阶段，岁运解释需要保留更多弹性。',
    opportunity: '适合只观察家庭环境、基础习惯与早年节律。',
    caution: '不做确定性断语。',
  },
};

const DOMAIN_LABEL: Record<BaziLuckCurveDomain, string> = {
  overall: '总览',
  career: '事业',
  wealth: '财运',
  relationship: '感情',
  health: '健康',
};

const DOMAIN_TEN_GOD_WEIGHT: Record<BaziLuckCurveDomain, Record<string, number>> = {
  overall: {
    正官: 6, 七杀: 6, 正财: 6, 偏财: 6, 正印: 6,
    偏印: 6, 食神: 6, 伤官: 6, 比肩: 6, 劫财: 6,
  },
  career: {
    正官: 12, 七杀: 12, 正印: 9, 偏印: 9, 食神: 8,
    伤官: 8, 正财: 5, 偏财: 5, 比肩: 4, 劫财: 4,
  },
  wealth: {
    正财: 12, 偏财: 12, 食神: 9, 伤官: 9, 比肩: 7,
    劫财: 7, 正官: 5, 七杀: 5, 正印: 4, 偏印: 4,
  },
  relationship: {
    正官: 10, 七杀: 10, 正财: 10, 偏财: 10, 比肩: 8,
    劫财: 8, 食神: 7, 伤官: 7, 正印: 5, 偏印: 5,
  },
  health: {
    正印: 4, 偏印: 4, 食神: 4, 伤官: 4, 比肩: 4,
    劫财: 4, 正官: 4, 七杀: 4, 正财: 4, 偏财: 4,
  },
};

const STEM_COMBINES = [
  ['甲', '己', '合土'],
  ['乙', '庚', '合金'],
  ['丙', '辛', '合水'],
  ['丁', '壬', '合木'],
  ['戊', '癸', '合火'],
] as const;

const BRANCH_COMBINES = [
  ['子', '丑', '合土'],
  ['寅', '亥', '合木'],
  ['卯', '戌', '合火'],
  ['辰', '酉', '合金'],
  ['巳', '申', '合水'],
  ['午', '未', '合土'],
] as const;

const BRANCH_CHONGS = [
  ['子', '午'],
  ['丑', '未'],
  ['寅', '申'],
  ['卯', '酉'],
  ['辰', '戌'],
  ['巳', '亥'],
] as const;

const BRANCH_HARMS = [
  ['子', '未'],
  ['丑', '午'],
  ['寅', '巳'],
  ['卯', '辰'],
  ['申', '亥'],
  ['酉', '戌'],
] as const;

const BRANCH_BREAKS = [
  ['子', '酉'],
  ['卯', '午'],
  ['辰', '丑'],
  ['未', '戌'],
  ['寅', '亥'],
  ['巳', '申'],
] as const;

const BRANCH_PUNISHES = [
  ['子', '卯', '无礼刑'],
  ['寅', '巳', '无恩刑'],
  ['巳', '申', '无恩刑'],
  ['寅', '申', '无恩刑'],
  ['丑', '戌', '恃势刑'],
  ['戌', '未', '恃势刑'],
  ['丑', '未', '恃势刑'],
] as const;

const BRANCH_SELF_PUNISHES = ['辰', '午', '酉', '亥'];

const BRANCH_TRINES = [
  [['申', '子', '辰'], '三合水局'],
  [['亥', '卯', '未'], '三合木局'],
  [['寅', '午', '戌'], '三合火局'],
  [['巳', '酉', '丑'], '三合金局'],
] as const;

const BRANCH_MEETINGS = [
  [['亥', '子', '丑'], '三会水局'],
  [['寅', '卯', '辰'], '三会木局'],
  [['巳', '午', '未'], '三会火局'],
  [['申', '酉', '戌'], '三会金局'],
] as const;

function daysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function addYearsToDate(year: number, month: number, day: number, years: number) {
  const targetYear = year + years;
  const targetDay = Math.min(day, daysInMonth(targetYear, month));
  return {
    year: targetYear,
    month,
    day: targetDay,
    text: `${targetYear}-${String(month).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`,
  };
}

type CalendarDate = { year: number; month: number; day: number };
type BirthClock = CalendarDate & { hour: number; minute: number };

function lunarAt(date: CalendarDate, hour = 12, minute = 0, second = 0) {
  return (Solar as SolarWithTime).fromYmdHms(date.year, date.month, date.day, hour, minute, second).getLunar();
}

function shiftClock(date: CalendarDate, minutes: number): BirthClock {
  const time = new Date(Date.UTC(date.year, date.month - 1, date.day, 0, minutes));
  return {
    year: time.getUTCFullYear(), month: time.getUTCMonth() + 1, day: time.getUTCDate(),
    hour: time.getUTCHours(), minute: time.getUTCMinutes(),
  };
}

function getBeijingBirth(input: BaziBirthInfo, hour: number, minute: number): BirthClock {
  // A recorded offset identifies the instant even when the caller omitted the derived fields.
  if (input.utcOffsetMinutes !== undefined) {
    return shiftClock(input, hour * 60 + minute + 480 - input.utcOffsetMinutes);
  }
  if (!input.unknownTime && input.solarTermYear !== undefined && input.solarTermMonth !== undefined &&
    input.solarTermDay !== undefined && input.solarTermHour !== undefined && input.solarTermMinute !== undefined) {
    return {
      year: input.solarTermYear, month: input.solarTermMonth, day: input.solarTermDay,
      hour: input.solarTermHour, minute: input.solarTermMinute,
    };
  }
  return { year: input.year, month: input.month, day: input.day, hour, minute };
}

function getLocalMeanBirth(input: BaziBirthInfo, civilClockHour: number, civilClockMinute: number) {
  if (
    !input.unknownTime &&
    input.localMeanSolarYear !== undefined &&
    input.localMeanSolarMonth !== undefined &&
    input.localMeanSolarDay !== undefined &&
    input.localMeanSolarHour !== undefined &&
    input.localMeanSolarMinute !== undefined
  ) {
    return {
      year: input.localMeanSolarYear,
      month: input.localMeanSolarMonth,
      day: input.localMeanSolarDay,
      hour: input.localMeanSolarHour,
      minute: input.localMeanSolarMinute,
    };
  }
  const meridian = (input.utcOffsetMinutes ?? 480) / 4;
  const adjusted = calcLongitudeAdjustedClock(civilClockHour, civilClockMinute, input.longitude ?? meridian, meridian);
  return shiftClock(input, adjusted.dayOffset * 1440 + adjusted.totalMinutes);
}

function setSectOne(eightChar: EightCharLike) {
  eightChar.setSect?.(1);
  return eightChar;
}

function representativeSolarDate(cycleYear: number, monthIndex: number) {
  return monthIndex === 12
    ? { year: cycleYear + 1, month: 1, day: 15 }
    : { year: cycleYear, month: monthIndex + 1, day: 15 };
}

function solarTermYear(date: CalendarDate, monthGanZhi: string) {
  const beforeLiChun = date.month === 1 || (date.month === 2 && monthGanZhi[1] === '丑');
  return beforeLiChun ? date.year - 1 : date.year;
}

function getPalaceEightChar(civil: EightCharLike, local: EightCharLike, beijing: BirthClock, mean: BirthClock) {
  if (civil.getMonth() === local.getMonth() && civil.getYear() === local.getYear()) return local;
  // The library needs the actual solar-term year/month and the local hour branch together.
  const month = civil.getMonth() as string;
  const index = '寅卯辰巳午未申酉戌亥子丑'.indexOf(month[1]) + 1;
  const middle = representativeSolarDate(solarTermYear(beijing, month), index);
  return setSectOne(lunarAt(middle, mean.hour, mean.minute).getEightChar() as EightCharLike);
}

function hourBranchToClockHour(hour: number) {
  if (hour <= 0) return 0;
  return Math.min(23, hour * 2);
}

function asElement(value: string): ElementName {
  const element = value[0] as ElementName;
  return ELEMENTS.includes(element) ? element : '土';
}

function getTenGod(dayStem: string, targetStem: string) {
  const dayElement = STEM_ELEMENT[dayStem] ?? '土';
  const targetElement = STEM_ELEMENT[targetStem] ?? '土';
  const samePolarity = STEM_YIN_YANG[dayStem] === STEM_YIN_YANG[targetStem];
  const relation = (ELEMENT_INDEX[targetElement] - ELEMENT_INDEX[dayElement] + 5) % 5;
  if (relation === 0) return samePolarity ? '比肩' : '劫财';
  if (relation === 1) return samePolarity ? '食神' : '伤官';
  if (relation === 2) return samePolarity ? '偏财' : '正财';
  if (relation === 3) return samePolarity ? '七杀' : '正官';
  return samePolarity ? '偏印' : '正印';
}

function getLifeStage(dayStem: string, branch: string) {
  const util = LunarUtil as unknown as {
    CHANG_SHENG_OFFSET?: Record<string, number>;
    CHANG_SHENG?: string[];
  };
  const offset = util.CHANG_SHENG_OFFSET?.[dayStem];
  const branchIndex = BRANCH_SEQUENCE.indexOf(branch);
  const stemIndex = STEM_SEQUENCE.indexOf(dayStem);
  if (offset === undefined || branchIndex < 0 || stemIndex < 0 || !util.CHANG_SHENG?.length) return '—';
  const index = (offset + (stemIndex % 2 === 0 ? branchIndex : -branchIndex) + 12) % 12;
  return util.CHANG_SHENG[index] ?? '—';
}

function hiddenQiLabel(index: number, total: number): BaziHiddenStem['qi'] {
  if (index === 0) return '本气';
  if (total === 2) return '余气';
  return index === 1 ? '中气' : '余气';
}

function hiddenQiWeight(index: number, total: number) {
  if (total <= 1) return 0.72;
  if (total === 2) return index === 0 ? 0.62 : 0.28;
  return index === 0 ? 0.58 : index === 1 ? 0.28 : 0.16;
}

function buildHiddenStemProfiles(stems: string[], dayStem: string): BaziHiddenStem[] {
  return stems.map((stem, index) => ({
    stem,
    tenGod: getTenGod(dayStem, stem),
    element: STEM_ELEMENT[stem] ?? '土',
    qi: hiddenQiLabel(index, stems.length),
    weight: hiddenQiWeight(index, stems.length),
  }));
}

function profileGanZhi(ganZhi: string, dayStem: string): GanZhiProfile {
  const stem = ganZhi.slice(0, 1);
  const branch = ganZhi.slice(1, 2);
  const hiddenStems = getHiddenStems(branch);
  const hiddenStemProfiles = buildHiddenStemProfiles(hiddenStems, dayStem);
  const tenGodBranches = hiddenStemProfiles.map(hiddenStem => hiddenStem.tenGod);
  return {
    ganZhi,
    stem,
    branch,
    stemElement: STEM_ELEMENT[stem] ?? '土',
    branchElement: BRANCH_ELEMENT[branch] ?? '土',
    tenGodStem: getTenGod(dayStem, stem),
    tenGodBranch: tenGodBranches[0] ?? '—',
    hiddenStems,
    tenGodBranches,
    hiddenStemProfiles,
    naYin: getNaYin(ganZhi),
  };
}

function getHiddenStems(branch: string) {
  return (LunarUtil.ZHI_HIDE_GAN?.[branch] ?? []) as string[];
}

function getTenGodBranches(dayStem: string, branch: string) {
  return getHiddenStems(branch).map(stem => getTenGod(dayStem, stem));
}

function getNaYin(ganZhi: string) {
  return (LunarUtil.NAYIN?.[ganZhi] as string | undefined) ?? '—';
}

function buildAuxiliaryPillar(
  key: BaziAuxiliaryPillar['key'],
  label: string,
  subLabel: string,
  profile: GanZhiProfile,
  dayStem: string,
  xunKong: string,
  isCurrent = false,
): BaziAuxiliaryPillar {
  return {
    ...profile,
    key,
    label,
    subLabel,
    lifeStage: getLifeStage(dayStem, profile.branch),
    xunKong,
    isCurrent,
  };
}

function scoreElements(pillars: BaziPillar[]): ElementBalance[] {
  const counts: Record<ElementName, number> = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
  pillars.forEach((pillar) => {
    counts[pillar.stemElement] += 1.2;
    counts[pillar.branchElement] += 1;
    pillar.hiddenStemProfiles.forEach((profile) => {
      counts[profile.element] += profile.weight;
    });
  });
  const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
  return ELEMENTS.map((name) => {
    const count = Number(counts[name].toFixed(2));
    const percent = total ? Math.round((count / total) * 100) : 0;
    return {
      name,
      count,
      score: Math.round(count * 10),
      percent,
      tone: percent <= 12 ? 'weak' : percent >= 25 ? 'strong' : 'balanced',
    };
  });
}

function buildPillar(
  key: PillarKey,
  label: string,
  eightChar: Record<string, () => string | string[]>,
  dayStem: string,
  isApproximate = false,
): BaziPillar {
  const prefix = key === 'time' ? 'Time' : `${key[0].toUpperCase()}${key.slice(1)}`;
  const stem = eightChar[`get${prefix}Gan`]() as string;
  const branch = eightChar[`get${prefix}Zhi`]() as string;
  const hiddenStems = eightChar[`get${prefix}HideGan`]() as string[];
  const tenGodBranches = hiddenStems.map(hiddenStem => getTenGod(dayStem, hiddenStem));
  const hiddenStemProfiles = hiddenStems.map((stem, index) => ({
    stem,
    tenGod: tenGodBranches[index] ?? getTenGod(dayStem, stem),
    element: STEM_ELEMENT[stem] ?? '土',
    qi: hiddenQiLabel(index, hiddenStems.length),
    weight: hiddenQiWeight(index, hiddenStems.length),
  }));
  return {
    key,
    label,
    ganZhi: eightChar[`get${prefix}`]() as string,
    stem,
    branch,
    stemElement: STEM_ELEMENT[stem] ?? asElement(eightChar[`get${prefix}WuXing`]() as string),
    branchElement: BRANCH_ELEMENT[branch] ?? asElement((eightChar[`get${prefix}WuXing`]() as string).slice(1)),
    tenGodStem: key === 'day' ? '日主' : getTenGod(dayStem, stem),
    tenGodBranch: tenGodBranches[0] ?? '—',
    tenGodBranches,
    hiddenStems,
    hiddenStemProfiles,
    naYin: eightChar[`get${prefix}NaYin`]() as string,
    lifeStage: getLifeStage(dayStem, branch),
    xunKong: LunarUtil.getXunKong(`${stem}${branch}`),
    isApproximate,
  };
}

function getDayMaster(stem: string): DayMasterProfile {
  const element = STEM_ELEMENT[stem] ?? '土';
  const copy = ELEMENT_COPY[element];
  return {
    stem,
    element,
    yinYang: STEM_YIN_YANG[stem] ?? '阳',
    title: `${stem}${element}日主 · ${copy.title}`,
    description: copy.description,
  };
}

function buildStructureEvidence(
  pillars: BaziPillar[],
  scoringPillars: BaziPillar[],
  dayMaster: DayMasterProfile,
): BaziStructureEvidence {
  const monthPillar = pillars[1];
  const monthMainQi = monthPillar.hiddenStemProfiles[0];
  const sameQiRoots = scoringPillars.flatMap((pillar) => {
    const sameElementStems = pillar.hiddenStemProfiles
      .filter(profile => profile.element === dayMaster.element)
      .map(profile => profile.stem);
    if (!sameElementStems.length) return [];
    return [{
      pillar: pillar.label,
      branch: pillar.branch,
      stems: sameElementStems,
      exactStem: sameElementStems.includes(dayMaster.stem),
    }];
  });
  const peerStems = scoringPillars
    .filter(pillar => pillar.key !== 'day' && pillar.stemElement === dayMaster.element)
    .map(pillar => `${pillar.label}${pillar.stem}`);
  const resourceStems = scoringPillars
    .filter(pillar => pillar.stemElement === RESOURCE_ELEMENT[dayMaster.element])
    .map(pillar => `${pillar.label}${pillar.stem}`);

  return {
    monthCommand: {
      branch: monthPillar.branch,
      element: monthPillar.branchElement,
      mainStem: monthMainQi?.stem ?? monthPillar.hiddenStems[0] ?? '—',
      mainTenGod: monthMainQi?.tenGod ?? monthPillar.tenGodBranch,
      season: MONTH_BRANCH_SEASON[monthPillar.branch] ?? '时节待核',
    },
    sameQiRoots,
    peerStems,
    resourceStems,
    note: '这里只列出月令、同气藏干与透干支持等可复核事实；得令、得地、得势仍需合看轻重、制化、调候与流通，本模块不据此自动判定身强身弱或喜用神。',
  };
}

function buildMethodology(input: BaziBirthInfo): BaziMethodology {
  return {
    calendarEngine: 'lunar-javascript 1.7.x · EightChar',
    pillarBoundary: '年柱按立春节气交接时刻，月柱按十二节交接时刻；不是按公历元旦或农历初一换柱。',
    dayBoundary: '采用 EightChar sect 1：出生按地方平太阳时 23:00 换日；流日、流时按观察时刻（北京时间）排，23:00 换日，不再套用出生地经度。',
    timeBasis: input.longitude !== undefined
      ? `${input.timeZone ? `保留出生地时区 ${input.timeZone}；` : ''}年、月柱以民用时刻对应的同一出生瞬时及北京时间节气边界判断；日、时柱另按时区标准经线与出生地经度差计算地方平太阳时。未计均时差，不宣称完整天文真太阳时。`
      : input.utcOffsetMinutes !== undefined && input.utcOffsetMinutes !== 480
        ? '年、月柱以出生瞬时换算至北京时间判断节气；未提供经度，日、时柱按出生地民用时间暂排。'
        : '未提供出生地时按北京时间排盘；临界时辰需补充地点复核。',
    luckStart: '大运顺逆按年干阴阳与性别，起运采用 lunar-javascript 的前后节时辰折算法（sect 1）；运表年段为库的年份索引，实际按交运日期切换。流年按各年同月日、同一北京时间取值，虚岁按农历年差加一。',
    calculated: ['四柱干支与节气边界', '十神、藏干、十二长生、纳音与旬空', '大运顺逆、起运日期、流年、流月、流日与流时干支', '可见的合、冲、刑、害、破、三合与三会'],
    notCalculated: ['身强身弱定级', '格局成败', '调候用神', '喜神与忌神', '合化是否成立', '具体事件与吉凶概率'],
  };
}

function chooseUsefulElements(elements: ElementBalance[], dayMaster: DayMasterProfile): ElementName[] {
  const sortedWeak = [...elements].sort((a, b) => a.count - b.count).map(item => item.name);
  const useful = sortedWeak.filter(name => name !== dayMaster.element).slice(0, 2);
  return useful.length ? useful : [dayMaster.element];
}

function buildInsights({ pillars, dayMaster, luck }: Pick<BaziChart, 'pillars' | 'dayMaster' | 'luck'>): BaziInsight[] {
  const [, month, day] = pillars;
  const monthPending = month.isApproximate;
  // 十神只用来选一个可核对的生活场景。日柱待定时，其他柱的十神也不能定。
  const questions: Record<string, { career: string; relationship: string }> = {
    比肩: {
      career: '回想最近一次两人搭档，最初说好各做哪一步，最后实际是谁做的？',
      relationship: '上次商量周末怎么过，两个人的想法都说出来了吗？可以问：“我想出去走走，你想怎么过？”',
    },
    劫财: {
      career: '最近一次一起完成的任务，交接记录和最后汇报里写的分工一致吗？',
      relationship: '上次有人说“我来吧”，你们理解的分工一样吗？比如：“我来订票，你方便查路线吗？”',
    },
    食神: {
      career: '翻一下最近交出的成果，哪一部分被别人直接用上了，具体用在了哪里？',
      relationship: '回想最近一次聊得轻松的对话，哪句话让你愿意接着说下去？比如：“后来呢？我想听听。”',
    },
    伤官: {
      career: '找出最近提过的一条改进建议，对照修改前后的版本，哪一点真的被采用了？',
      relationship: '上次提出不同意见时，对方回应的是哪一点？可以确认：“我说的是时间不合适，你听到的是什么？”',
    },
    正财: {
      career: '翻看最近一次工作约定，实际做了多少、拿到多少报酬，和事前谈好的一样吗？',
      relationship: '上次商量共同开销时，双方的预算都说清楚了吗？比如：“这次我能出两百，你觉得怎么分合适？”',
    },
    偏财: {
      career: '上次临时接活时，预计要花多久，最后实际花了多久、拿到多少报酬？',
      relationship: '上次临时改计划时，双方说的“晚点”是同一个时间吗？可以问：“我想的是八点，你几点方便？”',
    },
    正官: {
      career: '对照最近一次任务的要求和验收反馈，交付前说好的标准和最后采用的是同一套吗？',
      relationship: '回想上次约定，后来做的和说好的一致吗？比如：“我周五前给你答复，这样来得及吗？”',
    },
    七杀: {
      career: '上次临时来了急事，谁决定先做哪件事，手头原有的任务又是怎么安排的？',
      relationship: '上次意见不同时，你们怎么决定何时再谈？可以问：“我想先想一想，晚饭后再聊好吗？”',
    },
    正印: {
      career: '最近一次接手陌生任务，哪份资料或谁的示范帮你独立完成了哪一步？',
      relationship: '上次听到对方说累，你是怎么回应的？可以问：“现在想让我听你说，还是一起想办法？”',
    },
    偏印: {
      career: '找出同一件事用两种方法做的记录，哪一步用时不同，最后的结果有差别吗？',
      relationship: '上次想独处一会儿时，你怎么说的？比如：“我想先安静半小时，之后再一起吃饭好吗？”',
    },
  };
  const monthFact = monthPending ? '出生时间接近交节，月柱待确认。' : `月柱是${month.ganZhi}，月令是“${month.branch}”。`;
  const dayFact = day.isApproximate ? '出生时段可能跨过换日点，日柱和十神待确认。' : `日柱是${day.ganZhi}，日主是${dayMaster.stem}${dayMaster.element}。`;
  const careerQuestion = !monthPending && !day.isApproximate && questions[month.tenGodBranch]?.career;
  const relationshipQuestion = !day.isApproximate && questions[day.tenGodBranch]?.relationship;
  const habitQuestion = day.isApproximate ? '回想最近一次计划被打乱时，你先做了什么？' : {
    木: '拿一个月前定的计划对照，哪一步坚持了下来，哪一步后来改了做法？',
    火: '上次临时有了新点子，从说出来到动手试，中间发生了什么？',
    土: '上次有人请你帮忙，你答应之前有没有看过自己的日程？后来时间够用吗？',
    金: '回想最近一次做取舍，当时最看重的条件，事后看还重要吗？',
    水: '上次改变主意前，你听到了什么新消息？后来是怎么核实的？',
  }[dayMaster.element];
  const annual = luck.currentAnnual;
  const monthly = luck.currentLiuYue;
  return [
    {
      id: 'temperament',
      title: '性情结构',
      summary: `${dayFact}${monthFact}${habitQuestion}`,
    },
    {
      id: 'career',
      title: '事业财气',
      summary: careerQuestion
        ? `月柱是${month.ganZhi}。月令“${month.branch}”下方的“${month.tenGodBranch}”是十神之一。${careerQuestion}`
        : `${monthFact}${dayFact}回看最近一次任务，最初约定的分工和最后做的事有哪些不同？`,
    },
    {
      id: 'relationship',
      title: '感情关系',
      summary: relationshipQuestion
        ? `日柱是${day.ganZhi}。日支“${day.branch}”下方的“${day.tenGodBranch}”是十神之一。${relationshipQuestion}`
        : `${dayFact}${monthFact}回想最近一次约定，哪些是对方亲口说的，哪些是你自己的理解？比如：“我记得约的是周六，你呢？”`,
    },
    {
      id: 'timing',
      title: '流年提醒',
      summary: annual
        ? `所选时刻的流年是${annual.ganZhi}${monthly ? `，流月是${monthly.ganZhi}` : ''}。对照这段时间的日程和原计划，哪件事实际占用的时间变化最大？`
        : `${luck.direction === '待确认' ? '出生时段跨立春，年柱待确认。' : ''}所选时刻没有可核对的个人流年。请先核对出生时间和观察日期。`,
    },
  ];
}

type TimingContext = Pick<BaziChart, 'usefulElements' | 'dominantElement' | 'missingElements'>;

type RelationSource = {
  label: string;
  ganZhi: string;
  stem: string;
  branch: string;
};

function elementTimingTone(profile: GanZhiProfile, context: TimingContext) {
  const pair = Array.from(new Set([profile.stemElement, profile.branchElement]));
  const usefulHits = pair.filter(element => context.usefulElements.includes(element));
  const missingHits = pair.filter(element => context.missingElements.includes(element));
  const dominantHits = pair.filter(element => element === context.dominantElement);
  const base = `天干${profile.stem || '—'}属${profile.stemElement}，地支${profile.branch || '—'}属${profile.branchElement}`;
  if (usefulHits.length > 0) {
    return `${base}；其中${usefulHits.join('、')}与当前分布补偏线索相呼应，可观察它如何影响盘面节奏。`;
  }
  if (missingHits.length > 0) {
    return `${base}；${missingHits.join('、')}原局较少见，岁运带入时更适合观察新习惯与新表达。`;
  }
  if (dominantHits.length > 0) {
    return `${base}；会放大原局较显的${context.dominantElement}气，重点看能否流通而不偏执。`;
  }
  return `${base}；重点看它与日主、月令和当前大运是否形成顺畅承接。`;
}

function buildTimingNote(
  id: string,
  label: string,
  profile: GanZhiProfile,
  context: TimingContext,
  evidence: string[],
): BaziTimingNote {
  const copy = TEN_GOD_COPY[profile.tenGodStem] ?? TEN_GOD_COPY.日主;
  return {
    id,
    label,
    ganZhi: profile.ganZhi,
    tenGod: profile.tenGodStem,
    elementTone: elementTimingTone(profile, context),
    theme: copy.theme,
    opportunity: copy.opportunity,
    caution: copy.caution,
    evidence: [
      `${label}${profile.ganZhi}`,
      `天干${profile.stem || '—'}对日主为${profile.tenGodStem}`,
      `地支${profile.branch || '—'}主气对日主为${profile.tenGodBranch}`,
      `五行：${profile.stemElement}/${profile.branchElement}`,
      ...evidence,
    ],
  };
}

function pairMatches(pair: readonly string[], a: string, b: string) {
  return (pair[0] === a && pair[1] === b) || (pair[0] === b && pair[1] === a);
}

function relationCombinations(branches: readonly string[], sources: RelationSource[]) {
  return branches.reduce<RelationSource[][]>((combinations, branch) => {
    const matches = sources.filter(source => source.branch === branch);
    return combinations.flatMap(combination => matches.map(match => [...combination, match]));
  }, [[]]);
}

function relationNote(type: BaziRelation['type']) {
  if (type === '天干合') return '天干相合只确认两干有合意；能否合化还要看月令、引化与阻隔，本模块不自动判定合化。';
  if (type === '地支合') return '地支六合只确认两支有合意；是否成化仍需结合月令、透干、邻支和岁运力量，不单独定吉凶。';
  if (type === '地支冲') return '地支相冲主变动、拉扯或位置转换，重点看被触发的柱位与当下现实主题。';
  if (type === '地支刑') return '这里只标记可见刑意；三刑是否完整、力量轻重与实际含义仍需结合全局，不宜直接下断语。';
  if (type === '地支害') return '地支害在部分流派也称“穿”，这里只记录结构牵动，不据此推出具体事件。';
  if (type === '地支破') return '地支破属于流派使用程度不一的辅助关系，只作结构索引，优先级低于月令、旺衰与主要合冲。';
  if (type === '地支三合') return '这里只确认三合三支齐见；是否成局、是否改变化气，仍要看月令、透干和阻隔。';
  return '这里只确认三会三支齐见；能否成势及其轻重仍要结合月令、透干和全局制化。';
}

function buildBaziRelations(sources: RelationSource[]): BaziRelation[] {
  const relations: BaziRelation[] = [];
  const pushRelation = (
    type: BaziRelation['type'],
    tone: BaziRelation['tone'],
    participants: RelationSource[],
    pattern: string,
  ) => {
    const participantLabels = participants.map(item => `${item.label}${item.ganZhi}`);
    const id = `${type}-${pattern}-${participantLabels.join('-')}`;
    if (relations.some(item => item.id === id)) return;
    relations.push({
      id,
      type,
      tone,
      title: `${pattern} · ${participantLabels.join(' / ')}`,
      participants: participantLabels,
      pattern,
      note: relationNote(type),
    });
  };

  for (let i = 0; i < sources.length; i += 1) {
    for (let j = i + 1; j < sources.length; j += 1) {
      const left = sources[i];
      const right = sources[j];
      const stemCombine = STEM_COMBINES.find(([a, b]) => pairMatches([a, b], left.stem, right.stem));
      if (stemCombine) pushRelation('天干合', 'combine', [left, right], `${stemCombine[0]}${stemCombine[1]}${stemCombine[2]}`);

      const branchCombine = BRANCH_COMBINES.find(([a, b]) => pairMatches([a, b], left.branch, right.branch));
      if (branchCombine) pushRelation('地支合', 'combine', [left, right], `${branchCombine[0]}${branchCombine[1]}${branchCombine[2]}`);

      const branchChong = BRANCH_CHONGS.find(([a, b]) => pairMatches([a, b], left.branch, right.branch));
      if (branchChong) pushRelation('地支冲', 'conflict', [left, right], `${branchChong[0]}${branchChong[1]}冲`);

      const branchHarm = BRANCH_HARMS.find(([a, b]) => pairMatches([a, b], left.branch, right.branch));
      if (branchHarm) pushRelation('地支害', 'pressure', [left, right], `${branchHarm[0]}${branchHarm[1]}害`);

      const branchBreak = BRANCH_BREAKS.find(([a, b]) => pairMatches([a, b], left.branch, right.branch));
      if (branchBreak) pushRelation('地支破', 'pressure', [left, right], `${branchBreak[0]}${branchBreak[1]}破`);

      const branchPunish = BRANCH_PUNISHES.find(([a, b]) => pairMatches([a, b], left.branch, right.branch));
      if (branchPunish) pushRelation('地支刑', 'pressure', [left, right], `${branchPunish[0]}${branchPunish[1]}${branchPunish[2]}`);

      if (left.branch === right.branch && BRANCH_SELF_PUNISHES.includes(left.branch)) {
        pushRelation('地支刑', 'pressure', [left, right], `${left.branch}${left.branch}自刑`);
      }
    }
  }

  [...BRANCH_TRINES, ...BRANCH_MEETINGS].forEach(([branches, label]) => {
    relationCombinations(branches, sources).forEach(participants => {
      pushRelation(label.includes('三合') ? '地支三合' : '地支三会', 'flow', participants, label);
    });
  });

  return relations;
}

function clampScore(value: number) {
  return Math.max(18, Math.min(88, Math.round(value)));
}

function tenGodScore(tenGod: string, domain: BaziLuckCurveDomain) {
  return DOMAIN_TEN_GOD_WEIGHT[domain][tenGod] ?? 0;
}

function curveNote(domain: BaziLuckCurveDomain, year: BaziAnnualFortune) {
  if (domain === 'health') {
    return `${year.tenGodStem}参与本年身心节律主题；高低只表示结构牵动密度，不作疾病或健康好坏判断。`;
  }
  return `${year.tenGodStem}对应${TEN_GOD_COPY[year.tenGodStem]?.theme ?? '岁运主题变化'}，${DOMAIN_LABEL[domain]}曲线只表示该主题的相对关联度。`;
}

function annualRelationCount(
  year: BaziAnnualFortune,
  natalPillars: BaziPillar[],
  currentDaYun?: BaziDaYun,
) {
  const annualLabel = `${year.year}流年`;
  const sources: RelationSource[] = [
    ...natalPillars,
    ...(currentDaYun && !currentDaYun.isBeforeStart
      ? [{ label: '大运', ganZhi: currentDaYun.ganZhi, stem: currentDaYun.stem, branch: currentDaYun.branch }]
      : []),
    { label: annualLabel, ganZhi: year.ganZhi, stem: year.stem, branch: year.branch },
  ];
  return buildBaziRelations(sources)
    .filter(relation => relation.participants.some(participant => participant.startsWith(annualLabel)))
    .length;
}

function buildCurveDrivers(
  year: BaziAnnualFortune,
  context: TimingContext,
  domain: BaziLuckCurveDomain,
  relationCount: number,
) {
  const elements = [year.stemElement, year.branchElement];
  const drivers = [
    `天干${year.stem}${year.stemElement}，地支${year.branch}${year.branchElement}`,
    `${DOMAIN_LABEL[domain]}取${year.tenGodStem}为主题十神`,
  ];
  const usefulHits = elements.filter(element => context.usefulElements.includes(element));
  const missingHits = elements.filter(element => context.missingElements.includes(element));
  const dominantHits = elements.filter(element => element === context.dominantElement);
  if (usefulHits.length) drivers.push(`${usefulHits.join('、')}属于当前五行分布中的补偏观察项，不等同喜用`);
  if (missingHits.length) drivers.push(`${missingHits.join('、')}为原局少见之气`);
  if (dominantHits.length) drivers.push(`${context.dominantElement}气被岁运继续放大`);
  drivers.push(relationCount > 0
    ? `与原局或大运形成${relationCount}项可见合冲刑害破等结构关系`
    : '未检出与原局或大运的显式合冲刑害破关系');
  if (domain === 'health') drivers.push('健康线用于节律关注，不等同身体结论');
  return drivers;
}

function buildLuckCurve(
  annualFortunes: BaziAnnualFortune[],
  context: TimingContext,
  domain: BaziLuckCurveDomain,
  relationCounts: number[],
): BaziLuckCurvePoint[] {
  return annualFortunes.map((year, index) => {
    const elements = [year.stemElement, year.branchElement];
    const relationCount = relationCounts[index];
    const lessRepresentedActivation = elements.filter(element => context.missingElements.includes(element)).length * 4;
    const dominantActivation = elements.filter(element => element === context.dominantElement).length * 4;
    const relationActivation = Math.min(24, relationCount * 6);
    const domainBase = 32;
    const score = clampScore(
      domainBase +
      lessRepresentedActivation +
      dominantActivation +
      relationActivation +
      tenGodScore(year.tenGodStem, domain),
    );
    return {
      domain,
      year: year.year,
      age: year.age,
      ganZhi: year.ganZhi,
      score,
      level: score >= 64 ? '高' : score <= 44 ? '低' : '平',
      tenGod: year.tenGodStem,
      note: curveNote(domain, year),
      drivers: buildCurveDrivers(year, context, domain, relationCount),
    };
  });
}

function buildLuckCurves(
  annualFortunes: BaziAnnualFortune[],
  context: TimingContext,
  natalPillars: BaziPillar[],
  daYuns: BaziDaYun[],
): BaziLuckCurves {
  const relationCounts = annualFortunes.map(year =>
    annualRelationCount(year, natalPillars, daYuns.find(item => item.ganZhi === year.daYunGanZhi)),
  );
  return {
    overall: buildLuckCurve(annualFortunes, context, 'overall', relationCounts),
    career: buildLuckCurve(annualFortunes, context, 'career', relationCounts),
    wealth: buildLuckCurve(annualFortunes, context, 'wealth', relationCounts),
    relationship: buildLuckCurve(annualFortunes, context, 'relationship', relationCounts),
    health: buildLuckCurve(annualFortunes, context, 'health', relationCounts),
  };
}

function buildHealthReference(
  elements: ElementBalance[],
  dayMaster: DayMasterProfile,
  usefulElements: ElementName[],
): BaziHealthReference {
  const sorted = [...elements].sort((a, b) => {
    const toneScore = (item: ElementBalance) => item.tone === 'balanced' ? 0 : 1;
    return toneScore(b) - toneScore(a) || b.percent - a.percent;
  });
  const focus = sorted.slice(0, 3).map((item) => {
    const isUseful = usefulElements.includes(item.name);
    const toneText = item.tone === 'strong' ? '偏旺' : item.tone === 'weak' ? '偏弱' : '中和';
    return {
      element: item.name,
      tone: item.tone,
      percent: item.percent,
      note: `${item.name}在当前原始分布中为${toneText}，这里只用来提示生活节律的观察顺序，不映射器官、疾病或医学风险。`,
      rhythm: isUseful
        ? `${item.name}被列入分布补偏线索，可从稳定习惯、恢复节奏和现实支持入手。`
        : item.tone === 'strong'
          ? `${item.name}气已显，宜观察是否过度消耗同一套身心反应。`
          : `${item.name}气不显，宜用温和、可持续的方式补足相关生活节律。`,
    };
  });
  return {
    title: '生活节律自检',
    summary: `${dayMaster.stem}${dayMaster.element}日主；本区只提示睡眠、运动、压力与恢复的通用自检，不从五行百分比推断身体部位。`,
    focus,
    safetyNote: '本区不是医学诊断，也不推断疾病、器官、寿命、生育、用药或治疗。若已有不适或异常指标，请咨询医生。',
  };
}

function buildLuckInfo(
  eightChar: Record<string, (...args: unknown[]) => unknown>,
  input: BaziBirthInfo,
  dayStem: string,
  context: TimingContext,
  natalPillars: BaziPillar[],
  birth: { beijing: BirthClock; lunarYear: number; termNote?: string },
): BaziLuckInfo {
  const { beijing: beijingBirth, lunarYear: birthLunarYear } = birth;
  const directionUncertain = Boolean(natalPillars[0].isApproximate);
  const luckUncertain = directionUncertain || Boolean(natalPillars[1].isApproximate);
  const today = getShanghaiDateTimeParts();
  const hasExplicitTargetDate = input.targetYear !== undefined
    || input.targetMonth !== undefined
    || input.targetDay !== undefined;
  const currentYear = input.targetYear ?? today.year;
  const currentMonth = Math.min(12, Math.max(1, input.targetMonth ?? today.month));
  const currentDay = Math.min(
    daysInMonth(currentYear, currentMonth),
    Math.max(1, input.targetDay ?? (input.targetYear || input.targetMonth ? 15 : today.day)),
  );
  const currentHour = Math.min(23, Math.max(0, input.targetHour ?? (hasExplicitTargetDate ? 12 : today.hour)));
  const currentMinute = Math.min(59, Math.max(0, input.targetMinute ?? (hasExplicitTargetDate ? 0 : today.minute)));
  const observedDate = addYearsToDate(currentYear, currentMonth, currentDay, 0);
  const observedLunar = lunarAt(observedDate, currentHour, currentMinute);
  const observedEightChar = setSectOne(observedLunar.getEightChar() as EightCharLike);
  const observedJie = observedLunar.getCurrentJie();
  const observedYearGanZhi = observedEightChar.getYear() as string;
  const observedMonthGanZhi = observedEightChar.getMonth() as string;
  const observedDayGanZhi = observedEightChar.getDay() as string;
  const observedTimeGanZhi = observedEightChar.getTime() as string;
  const birthDate = addYearsToDate(beijingBirth.year, beijingBirth.month, beijingBirth.day, 0);
  const beforeBirth = observedDate.text < birthDate.text || (
    observedDate.text === birthDate.text && !input.unknownTime && input.clockHour !== undefined &&
    input.sourceTimePrecision !== 'shichen' && currentHour * 60 + currentMinute < beijingBirth.hour * 60 + beijingBirth.minute
  );
  const yun = eightChar.getYun(input.gender === 'male' ? 1 : 0, 1) as YunLike;
  const yunStart = yun.getStartSolar();
  // Index zero is the period before the first decade, not a ten-year period.
  const count = Math.max(10, 2 + Math.floor((currentYear - yunStart.getYear()) / 10));
  const daYuns = (luckUncertain ? [] : yun.getDaYun(count)).map((daYun): BaziDaYun => {
    const ganZhi = daYun.getGanZhi();
    const isBeforeStart = daYun.getIndex() === 0 || !ganZhi;
    const profile = isBeforeStart
      ? {
          ganZhi: '起运前',
          stem: '',
          branch: '',
          stemElement: '土' as ElementName,
          branchElement: '土' as ElementName,
          tenGodStem: '童限',
          tenGodBranch: '—',
          hiddenStems: [],
          tenGodBranches: [],
          hiddenStemProfiles: [],
          naYin: '—',
        }
      : profileGanZhi(ganZhi, dayStem);
    const index = daYun.getIndex();
    const startDate = index === 0
      ? birthDate
      : addYearsToDate(yunStart.getYear(), yunStart.getMonth(), yunStart.getDay(), (index - 1) * 10);
    const endDateExclusive = addYearsToDate(yunStart.getYear(), yunStart.getMonth(), yunStart.getDay(), index * 10);
    // For same-year starts, the library's pre-decade index ends before the birth year.
    const endYear = Math.max(daYun.getStartYear(), daYun.getEndYear());
    const endAge = Math.max(daYun.getStartAge(), daYun.getEndAge());
    return {
      ...profile,
      index,
      startYear: daYun.getStartYear(),
      endYear,
      startAge: daYun.getStartAge(),
      endAge,
      yearRange: `${daYun.getStartYear()}-${endYear}`,
      ageRange: `${daYun.getStartAge()}-${endAge}岁`,
      startDate: startDate.text,
      endDateExclusive: endDateExclusive.text,
      xun: isBeforeStart ? '' : daYun.getXun(),
      xunKong: isBeforeStart ? '' : daYun.getXunKong(),
      isBeforeStart,
      isCurrent: !beforeBirth && observedDate.text >= startDate.text && observedDate.text < endDateExclusive.text,
    };
  });
  const currentDaYun = daYuns.find(item => item.isCurrent);
  const decade = currentDaYun && !currentDaYun.isBeforeStart ? currentDaYun : undefined;
  const annualFortunes: BaziAnnualFortune[] = [];
  // Each button retains the observed month/day/time. Sample the same instant it will open.
  const firstYear = Math.max(MIN_LIUNIAN_YEAR, decade?.startYear ?? currentYear);
  const lastYear = Math.min(MAX_LIUNIAN_YEAR, decade ? decade.endYear + 1 : currentYear + 4);
  if (!directionUncertain && !beforeBirth) {
    for (let year = firstYear; year <= lastYear; year++) {
      const date = addYearsToDate(currentYear, currentMonth, currentDay, year - currentYear);
      const period = daYuns.find(item => date.text >= item.startDate && date.text < item.endDateExclusive);
      if (decade && period !== decade) continue;
      const lunar = year === currentYear ? observedLunar : lunarAt(date, currentHour, currentMinute);
      const ganZhi = (lunar.getEightChar() as EightCharLike).getYear() as string;
      annualFortunes.push({
        ...profileGanZhi(ganZhi, dayStem),
        year,
        age: lunar.getYear() - birthLunarYear + 1,
        xun: LunarUtil.getXun(ganZhi),
        xunKong: LunarUtil.getXunKong(ganZhi),
        daYunGanZhi: period?.ganZhi ?? '待确认',
      });
    }
  }
  // Leap-day anniversaries can include eleven February 28 samples. Keep the selected year.
  if (annualFortunes.length > 10) {
    if (annualFortunes[0].year === currentYear) annualFortunes.pop();
    else annualFortunes.shift();
  }
  const currentAnnual = annualFortunes.find(item => item.year === currentYear);

  // The observed solar-term year may precede the first LiuNian or outlive the listed decades.
  const cycleYear = solarTermYear(observedDate, observedMonthGanZhi);
  const monthlyFortunes: BaziMonthlyFortune[] = MONTH_NAMES.map((monthName, index) => {
    const month = index + 1;
    const representative = representativeSolarDate(cycleYear, month);
    const ganZhi = (lunarAt(representative).getEightChar() as EightCharLike).getMonth() as string;
    return {
      ...profileGanZhi(ganZhi, dayStem),
      month,
      monthName,
      representativeYear: representative.year,
      representativeMonth: representative.month,
      representativeDay: representative.day,
      xun: LunarUtil.getXun(ganZhi),
      xunKong: LunarUtil.getXunKong(ganZhi),
      annualGanZhi: observedYearGanZhi,
      isCurrent: ganZhi === observedMonthGanZhi,
    };
  });
  const currentLiuYue = monthlyFortunes.find(month => month.isCurrent);
  const currentLiuRiProfile = profileGanZhi(observedDayGanZhi, dayStem);
  const currentLiuShiProfile = profileGanZhi(observedTimeGanZhi, dayStem);
  const targetDateLabel = `${currentYear}.${String(currentMonth).padStart(2, '0')}.${String(currentDay).padStart(2, '0')}`;
  const targetTimeLabel = `${String(currentHour).padStart(2, '0')}:${String(currentMinute).padStart(2, '0')}`;
  const currentLiuRi = buildAuxiliaryPillar(
    'liuri',
    '流日',
    targetDateLabel,
    currentLiuRiProfile,
    dayStem,
    LunarUtil.getXunKong(observedDayGanZhi),
    true,
  );
  const currentLiuShi = buildAuxiliaryPillar(
    'liushi',
    '流时',
    `${targetDateLabel} ${targetTimeLabel}`,
    currentLiuShiProfile,
    dayStem,
    LunarUtil.getXunKong(observedTimeGanZhi),
    true,
  );
  const auxiliaryPillars: BaziAuxiliaryPillar[] = [
    currentDaYun && !currentDaYun.isBeforeStart
      ? buildAuxiliaryPillar('dayun', '大运', estimatedLuckStart(input) ? '暂排大运，交运日期待核' : `${currentDaYun.startDate} 起`,
        currentDaYun, dayStem, currentDaYun.xunKong, true)
      : undefined,
    currentAnnual
      ? buildAuxiliaryPillar('liunian', '流年', `${currentYear}年 · 虚岁${currentAnnual.age}`, currentAnnual, dayStem, currentAnnual.xunKong, true)
      : undefined,
    currentLiuYue
      ? buildAuxiliaryPillar('liuyue', '流月', `${targetDateLabel} · ${currentLiuYue.monthName}月`, currentLiuYue, dayStem, currentLiuYue.xunKong, true)
      : undefined,
    currentLiuRi,
    currentLiuShi,
  ].filter((item): item is BaziAuxiliaryPillar => Boolean(item));
  const currentDaYunNote = currentDaYun && !currentDaYun.isBeforeStart
    ? buildTimingNote('current-dayun', '当前大运', currentDaYun, context, [
        `${currentDaYun.startDate} 起，至 ${currentDaYun.endDateExclusive} 前`,
        `旬空：${currentDaYun.xunKong || '—'}`,
      ])
    : undefined;
  const annualNotes = annualFortunes.map(year => buildTimingNote(
    `annual-${year.year}`,
    `${year.year}流年`,
    year,
    context,
    [
      `虚岁${year.age}，所处大运：${year.daYunGanZhi}`,
      `旬空：${year.xunKong || '—'}`,
    ],
  ));
  const confirmedPillars = natalPillars.filter(pillar => !pillar.isApproximate);
  const relations = buildBaziRelations([...confirmedPillars, ...auxiliaryPillars]);
  const luckCurves = buildLuckCurves(annualFortunes, context, confirmedPillars, daYuns);
  const luckCurve = luckCurves.overall;

  const startParts = [
    yun.getStartYear() ? `${yun.getStartYear()}年` : '',
    yun.getStartMonth() ? `${yun.getStartMonth()}个月` : '',
    yun.getStartDay() ? `${yun.getStartDay()}天` : '',
  ].filter(Boolean);
  const observationNotes = [
    birth.termNote,
    directionUncertain
      ? '出生时段跨立春，年柱与大运顺逆待确认，暂停唯一运限。'
      : luckUncertain
        ? '出生时段跨月柱节界，月柱和交运日期待确认，不指定唯一大运。'
        : input.unknownTime ? '时辰不详，大运日期按出生地正午暂估，交运前后需复核。' : '',
    beforeBirth ? '观察时刻早于出生时刻，不列虚岁与个人流年。' : '',
    observedJie
      ? `北京时间 ${observedJie.getSolar().toYmdHms()} 交${observedJie.getName()}，本次按 ${targetTimeLabel}:00 取值。`
      : '',
  ].filter(Boolean);

  return {
    direction: directionUncertain ? '待确认' : yun.isForward() ? '顺行' : '逆行',
    startSolar: input.unknownTime || luckUncertain ? '待时辰确认' : yunStart.toYmd(),
    startAgeText: luckUncertain
      ? '出生时段跨节，起运待确认'
      : input.unknownTime
        ? '时辰不详，起运岁数仅作区间参考'
        : (startParts.length ? startParts.join('') : '出生后不久'),
    currentYear,
    currentMonth,
    currentDay,
    currentHour,
    currentMinute,
    observationNote: observationNotes.join(' ') || undefined,
    currentDaYun: directionUncertain ? undefined : currentDaYun,
    currentAnnual: directionUncertain ? undefined : currentAnnual,
    currentLiuYue: directionUncertain ? undefined : currentLiuYue,
    currentLiuRi: directionUncertain ? undefined : currentLiuRi,
    currentLiuShi: directionUncertain ? undefined : currentLiuShi,
    daYuns: directionUncertain ? [] : daYuns,
    annualFortunes: directionUncertain ? [] : annualFortunes,
    monthlyFortunes: directionUncertain ? [] : monthlyFortunes,
    auxiliaryPillars: directionUncertain ? [] : auxiliaryPillars,
    currentDaYunNote: directionUncertain ? undefined : currentDaYunNote,
    annualNotes: directionUncertain ? [] : annualNotes,
    relations: directionUncertain ? [] : relations,
    luckCurve: directionUncertain ? [] : luckCurve,
    luckCurves: directionUncertain
      ? { overall: [], career: [], wealth: [], relationship: [], health: [] }
      : luckCurves,
  };
}

function civilClock(input: BaziBirthInfo) {
  if (input.unknownTime) return { hour: 12, minute: 0 };
  if (input.clockHour !== undefined) return { hour: input.clockHour, minute: input.clockMinute ?? 0 };
  // An hour index already denotes a local branch. Undo the longitude shift before applying it.
  const meridian = (input.utcOffsetMinutes ?? 480) / 4;
  const correction = calcLongitudeAdjustedClock(0, 0, input.longitude ?? meridian, meridian);
  return shiftClock(input, hourBranchToClockHour(input.hour) * 60 - correction.totalMinutes);
}

function isBranchOnly(input: BaziBirthInfo) {
  return !input.unknownTime && (input.sourceTimePrecision === 'shichen' || input.clockHour === undefined);
}

function birthBoundarySamples(input: BaziBirthInfo, civilMinutes: number, beijing: BirthClock, mean: BirthClock) {
  if (!input.unknownTime && !isBranchOnly(input)) return [];
  let first = 0;
  let last = 1439;
  if (!input.unknownTime) {
    // Legacy indices 0 and 12 specify separate halves; a "子时" selection does not.
    const splitZi = input.sourceTimePrecision !== 'shichen' && (input.hour === 0 || input.hour === 12);
    const duration = splitZi ? 60 : 120;
    const start = civilMinutes - (mean.hour * 60 + mean.minute + 60) % duration;
    // A branch split by civil midnight can occur at either end of this birth date.
    if (start >= 0 && start + duration - 1 <= last) {
      first = start;
      last = start + duration - 1;
    }
  }
  return [first, last].map((minute, index) => {
    const delta = minute - civilMinutes;
    const term = shiftClock(beijing, beijing.hour * 60 + beijing.minute + delta);
    const local = shiftClock(mean, mean.hour * 60 + mean.minute + delta);
    const calendar = lunarAt(term, term.hour, term.minute, index === 0 ? 0 : 59);
    const localChart = setSectOne(lunarAt(local, local.hour, local.minute).getEightChar() as EightCharLike);
    return { term: calendar.getEightChar() as EightCharLike, day: localChart.getDay() as string };
  });
}

export function generateBaziChart(input: BaziBirthInfo): BaziChart {
  const { hour: clockHour, minute: clockMinute } = civilClock(input);
  const beijing = getBeijingBirth(input, clockHour, clockMinute);
  const civilLunar = lunarAt(beijing, beijing.hour, beijing.minute);
  const civilEightChar = setSectOne(civilLunar.getEightChar() as EightCharLike);
  const localMeanBirth = getLocalMeanBirth(input, clockHour, clockMinute);
  const localLunar = lunarAt(localMeanBirth, localMeanBirth.hour, localMeanBirth.minute);
  const localEightChar = setSectOne(localLunar.getEightChar() as EightCharLike);
  const palaceEightChar = getPalaceEightChar(civilEightChar, localEightChar, beijing, localMeanBirth);
  const dayStem = localEightChar.getDayGan() as string;
  const bounds = birthBoundarySamples(input, clockHour * 60 + clockMinute, beijing, localMeanBirth);
  // A minute-precision input can still straddle the exact second of a solar term.
  const birthJie = civilLunar.getCurrentJie();
  const jieTime = birthJie?.getSolar();
  const termNote = !bounds.length && birthJie && jieTime && jieTime.getHour() === beijing.hour &&
    jieTime.getMinute() === beijing.minute && jieTime.getSecond() > 0
    ? `出生分钟内交${birthJie.getName()}（北京时间 ${[jieTime.getHour(), jieTime.getMinute(), jieTime.getSecond()].map(n => String(n).padStart(2, '0')).join(':')}），按该分钟第 0 秒暂排，请核对交节前后。`
    : undefined;
  const directionUncertain = Boolean(termNote && birthJie?.getName() === '立春')
    || bounds.some(point => point.term.getYear() !== civilEightChar.getYear());
  const monthBoundaryUncertain = Boolean(termNote)
    || bounds.some(point => point.term.getMonth() !== civilEightChar.getMonth());
  const alternateDayGanZhi = bounds.find(point => point.day !== localEightChar.getDay())?.day;

  const pillars = [
    buildPillar('year', '年柱', civilEightChar as Record<string, () => string | string[]>, dayStem, directionUncertain),
    buildPillar('month', '月柱', civilEightChar as Record<string, () => string | string[]>, dayStem, monthBoundaryUncertain),
    buildPillar('day', '日柱', localEightChar as Record<string, () => string | string[]>, dayStem, Boolean(alternateDayGanZhi)),
    buildPillar('time', '时柱', localEightChar as Record<string, () => string | string[]>, dayStem, Boolean(input.unknownTime || alternateDayGanZhi)),
  ];
  const scoringPillars = input.unknownTime
    ? pillars.filter(pillar => pillar.key !== 'time')
    : pillars;
  const elementBasis = input.unknownTime ? 'three-pillars-estimate' : 'four-pillars';
  const uncertaintyNotes: string[] = [];
  if (termNote) uncertaintyNotes.push(termNote);
  if (input.unknownTime) {
    uncertaintyNotes.push('时辰不详：时柱不参与五行百分比、补偏观察、缺项判断或合冲刑害。');
  } else if (isBranchOnly(input)) {
    uncertaintyNotes.push('只知时辰，所示钟点为暂排时刻，起运日期需结合实际出生时间复核。');
  }
  if (alternateDayGanZhi) {
    uncertaintyNotes.push(`出生时段跨地方平太阳时 23:00，日柱还可能为${alternateDayGanZhi}；当前日主、十神和五行分布仅代表暂排方案。`);
  }
  if (directionUncertain) {
    uncertaintyNotes.push('出生时段跨年柱节界，年柱与大运顺逆均待时刻确认，当前不显示唯一运限。');
  } else if (monthBoundaryUncertain) {
    uncertaintyNotes.push('出生时段跨月柱节界，月柱、月令及起运细节待时刻确认。');
  } else if (input.unknownTime) {
    uncertaintyNotes.push('起运日期会受出生时刻影响，当前顺逆与年度区间仍需在确认时刻后复核。');
  }
  const elements = scoreElements(scoringPillars);
  const dayMaster = getDayMaster(pillars[2].stem);
  const structureEvidence = buildStructureEvidence(pillars, scoringPillars, dayMaster);
  const methodology = buildMethodology(input);
  const sortedElements = [...elements].sort((a, b) => b.count - a.count);
  const usefulElements = chooseUsefulElements(elements, dayMaster);
  const missingElements = elements.filter(item => item.percent <= 5).map(item => item.name);
  const healthReference = buildHealthReference(elements, dayMaster, usefulElements);
  const summary = [
    alternateDayGanZhi ? '出生时段跨换日点，日主和十神待确认。' : `${dayMaster.stem}${dayMaster.element}日主。`,
    monthBoundaryUncertain ? '出生时段跨节界，月令待确认。' : '',
    input.unknownTime
      ? '时辰不详，五行按年、月、日三柱估算；时柱仅暂排，不纳入评分。'
      : alternateDayGanZhi ? '时柱暂排。' : `时柱为${pillars[3].ganZhi}。`,
    alternateDayGanZhi || monthBoundaryUncertain ? '五行分布仅代表暂排方案。'
      : `五行以${sortedElements[0].name}气较显，可优先观察${usefulElements.join('、')}相关的生活与选择线索。`,
  ].join('');

  const partial = {
    dayMaster,
    elements,
    usefulElements,
    dominantElement: sortedElements[0].name,
    missingElements,
  };
  const clockText = `${String(clockHour).padStart(2, '0')}:${String(clockMinute).padStart(2, '0')}`;
  const birthTimeText = input.unknownTime ? '时辰不详'
    : isBranchOnly(input) ? `${clockText}（时辰暂排）` : clockText;
  const luck = buildLuckInfo(civilEightChar, input, dayStem, partial, pillars, { beijing, lunarYear: civilLunar.getYear(), termNote });

  return {
    birthInfo: input,
    solarText: `${input.year}年${input.month}月${input.day}日 · ${birthTimeText}`,
    lunarText: `农历${civilLunar.getYearInChinese()}年${civilLunar.getMonthInChinese()}月${civilLunar.getDayInChinese()}`,
    pillars,
    elements,
    elementBasis,
    uncertaintyNotes,
    dayMaster,
    structureEvidence,
    methodology,
    usefulElements,
    dominantElement: sortedElements[0].name,
    missingElements,
    taiYuan: civilEightChar.getTaiYuan() as string,
    mingGong: palaceEightChar.getMingGong() as string,
    shenGong: palaceEightChar.getShenGong() as string,
    luck,
    healthReference,
    summary,
    insights: buildInsights({ pillars, dayMaster, luck }),
    safetyNote: '八字命理适合作为自我观察和传统文化学习参考，不构成医疗、法律、投资、婚恋或重大人生决策建议。',
  };
}
