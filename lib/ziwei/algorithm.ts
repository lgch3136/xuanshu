/**
 * 紫微斗数排盘算法 — 基于 iztro 开源库
 * https://github.com/SylarLong/iztro
 */

import { astro } from 'iztro';
import * as calendar from 'lunar-javascript';
import type { BirthInfo, LunarInfo, Star, Palace, DaXian, ZiweiChart } from './types';
import { BRANCHES, STEMS } from './constants';
import {
  formatZiweiTargetDate,
  getDaXianYearRange,
  getDefaultZiweiTargetMoment,
  getNominalAge,
  resolveZiweiAge,
} from './time-navigation';
// 飞星派工具仅供独立研究；主排盘以 iztro 返回的本命与限运层为准。
// import { detectSelfSihua, getSiHuaByStem } from './sihua';

// ─── 农历信息（兼容保留）────────────────────────────────────────
export function getLunarInfo(year: number, month: number, day: number): LunarInfo {
  const solar = calendar.Solar.fromYmd(year, month, day);
  const lunar = solar.getLunar();
  const yearStem = STEMS.indexOf(lunar.getYearGan());
  const yearBranch = BRANCHES.indexOf(lunar.getYearZhi());
  const rawMonth = lunar.getMonth();
  return {
    lunarYear: lunar.getYear(),
    lunarMonth: Math.abs(rawMonth),
    lunarDay: lunar.getDay(),
    yearStem: yearStem >= 0 ? yearStem : 0,
    yearBranch: yearBranch >= 0 ? yearBranch : 0,
    isLeapMonth: rawMonth < 0,
  };
}

// ─── 亮度映射 ────────────────────────────────────────────────────
function mapBrightness(b?: string): 'bright' | 'normal' | 'dim' {
  if (!b) return 'normal';
  if (b === '庙' || b === '旺') return 'bright';
  if (b === '陷' || b === '不') return 'dim';
  return 'normal';
}

// ─── 星曜类型映射 ────────────────────────────────────────────────
const SHA_STARS = new Set(['擎羊', '陀罗', '火星', '铃星', '地空', '地劫',
  '天空', '旬空', '截路', '大耗', '天使', '天伤']);
const LUCKY_STARS = new Set(['文昌', '文曲', '左辅', '右弼', '天魁', '天钺',
    '禄存', '天马', '天官', '天福', '天才', '天寿', '三台', '八座', '恩光',
    '天贵', '台辅', '龙池', '凤阁']);

export function mapStarType(starName: string, iztroType: string): Star['type'] {
  if (SHA_STARS.has(starName)) return 'sha';
  if (LUCKY_STARS.has(starName)) return 'lucky';
  const t = (iztroType ?? '').toLowerCase();
  if (t === '主星' || t === 'major') return 'major';
  if (t === '煞星' || t === 'tough') return 'sha';
  if (
    t === '吉星' ||
    t === 'soft' ||
    t === 'lucun' ||
    t === 'tianma' ||
    t === '禄存' ||
    t === '天马'
  ) return 'lucky';
  return 'minor';
}

// 本地声明仅覆盖阳历转农历；这里仅补充春节反查所需的库接口。
const { Lunar } = calendar as typeof calendar & {
  Lunar: { fromYmd(year: number, month: number, day: number): { getSolar(): { toYmd(): string } } };
};

// 相邻两限共用一个春节，只缓存年号对应的公共日历日期。
const springFestivals = new Map<number, string>();
function lunarNewYear(year: number): string {
  const cached = springFestivals.get(year);
  if (cached) return cached;
  const date = Lunar.fromYmd(year, 1, 1).getSolar().toYmd();
  springFestivals.set(year, date);
  return date;
}

export function getDaXianDates(lunarBirthYear: number, startAge: number, endAge: number) {
  const [startYear, endYear] = getDaXianYearRange(lunarBirthYear, startAge, endAge);
  const startDate = lunarNewYear(startYear);
  const nextStart = lunarNewYear(endYear + 1);
  const endDate = new Date(Date.parse(nextStart) - 86_400_000).toISOString().slice(0, 10);
  return { startDate, endDate };
}

/** 本命和运限必须复用同一排盘时刻，原始公历、农历生日不随安星规则改写。 */
export function createZiweiAstrolabe(birthInfo: BirthInfo) {
  const year = birthInfo.localMeanSolarYear ?? birthInfo.year;
  const month = birthInfo.localMeanSolarMonth ?? birthInfo.month;
  const day = birthInfo.localMeanSolarDay ?? birthInfo.day;
  const lunarInfo = getLunarInfo(year, month, day);
  // iztro 2.5.8 的本命 fixLunarMonthIndex 对索引 12 跳过闰月分月，
  // 但流月仍按后半月取次月。仅此处用等价的次日早子，避免重复进日。
  const leapLateZi = birthInfo.hour === 12 && lunarInfo.isLeapMonth && lunarInfo.lunarDay > 15;
  const solarDate = leapLateZi
    ? new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10)
    : formatZiweiTargetDate({ year, month, day });
  const astrolabe = astro.bySolar(
    solarDate, leapLateZi ? 0 : birthInfo.hour, birthInfo.gender === 'male' ? '男' : '女', true, 'zh-CN',
  );
  return { astrolabe, lunarInfo };
}

// ─── 五行局名称 → 数字 ──────────────────────────────────────────
function parseWuxingJu(name: string): number {
  if (name.includes('二')) return 2;
  if (name.includes('三')) return 3;
  if (name.includes('四')) return 4;
  if (name.includes('五')) return 5;
  if (name.includes('六')) return 6;
  return 3;
}

// ─── 主函数：生成命盘 ────────────────────────────────────────────
export function generateChart(birthInfo: BirthInfo): ZiweiChart {
  const { astrolabe, lunarInfo } = createZiweiAstrolabe(birthInfo);

  // ── 组装十二宫 ──
  const palaces: Palace[] = astrolabe.palaces.map(p => {
    const branch = BRANCHES.indexOf(p.earthlyBranch as string);
    const stem   = STEMS.indexOf(p.heavenlyStem as string);

    // 合并所有星：主星 + 次星 + 杂耀
    const allStars: Star[] = [
      ...(p.majorStars ?? []).map(s => ({
        name:       s.name as string,
        type:       'major' as const,
        brightness: mapBrightness(s.brightness as string),
        brightnessLabel: (s.brightness as string) || undefined,
        siHua:      s.mutagen as Star['siHua'],
      })),
      ...(p.minorStars ?? []).map(s => ({
        name:            s.name as string,
        type:            mapStarType(s.name as string, s.type as string),
        brightness:      mapBrightness(s.brightness as string),
        brightnessLabel: (s.brightness as string) || undefined,
        siHua:           s.mutagen as Star['siHua'],
      })),
      ...(p.adjectiveStars ?? []).map(s => ({
        name:            s.name as string,
        type:            mapStarType(s.name as string, s.type as string),
        brightness:      mapBrightness(s.brightness as string),
        brightnessLabel: (s.brightness as string) || undefined,
        siHua:           s.mutagen as Star['siHua'],
      })),
    ];

    const range = p.decadal?.range;
    return {
      branch:        branch >= 0 ? branch : 0,
      stem:          stem >= 0 ? stem : 0,
      name:          p.name as string,
      stars:         allStars,
      daXianAge:     range ? [range[0], range[1]] as [number, number] : undefined,
      isMingGong:    p.name === '命宫',
      isShenGong:    p.isBodyPalace ?? false,
      isCurrentDaXian: false,
      changsheng12:  p.changsheng12 as string,
      boshi12:       p.boshi12 as string,
      jiangqian12:   p.jiangqian12 as string,
      suiqian12:     p.suiqian12 as string,
    };
  });

  // ── 当前虚岁 & 大限 ──
  const today = getDefaultZiweiTargetMoment();
  const currentYear = getLunarInfo(today.year, today.month, today.day).lunarYear;
  const currentAge = resolveZiweiAge(getNominalAge(lunarInfo.lunarYear, currentYear), birthInfo, today);

  palaces.forEach(p => {
    if (p.daXianAge && currentAge >= p.daXianAge[0] && currentAge <= p.daXianAge[1]) {
      p.isCurrentDaXian = true;
    }
  });

  // ── 借对宫结构化字段（codex P0：避免文案层从自然语言反查借宫信息）──
  palaces.forEach(p => {
    p.oppositeBranch = (p.branch + 6) % 12;
    const mainStars = p.stars.filter(s => s.type === 'major');
    p.isEmpty = mainStars.length === 0;
    if (p.isEmpty) {
      const oppPalace = palaces.find(q => q.branch === p.oppositeBranch);
      if (oppPalace) {
        p.borrowedFromBranch = oppPalace.branch;
        p.borrowedFromName = oppPalace.name;
        p.borrowedStars = oppPalace.stars.filter(s => s.type === 'major').map(s => s.name);
      }
    }
  });

  // ── 关键宫支 ──
  const mingGongBranch = BRANCHES.indexOf(astrolabe.earthlyBranchOfSoulPalace as string);
  const shenGongBranch = BRANCHES.indexOf(astrolabe.earthlyBranchOfBodyPalace as string);
  const wuxingJuName   = astrolabe.fiveElementsClass as string;
  const wuxingJu       = parseWuxingJu(wuxingJuName);
  const soulMaster     = astrolabe.soul as string;
  const bodyMaster     = astrolabe.body as string;

  // ── 紫微星位置 ──
  const ziweiPalace = palaces.find(p => p.stars.some(s => s.name === '紫微' && s.type === 'major'));
  const ziweiPos    = ziweiPalace?.branch ?? 0;

  // ── 大限数组：宫位与年龄区间直接使用 iztro 本命盘数据 ──
  const daXians: DaXian[] = palaces
    .filter(p => p.daXianAge)
    .sort((a, b) => a.daXianAge![0] - b.daXianAge![0])
    .map(p => ({
      startAge:    p.daXianAge![0],
      endAge:      p.daXianAge![1],
      ...getDaXianDates(lunarInfo.lunarYear, ...p.daXianAge!),
      palaceBranch: p.branch,
      palaceName:   p.name,
    }));

  // 当前主流程不生成宫干自化；相关工具保留在独立研究模块。

  const currentDaXianIndex = daXians.findIndex(
    dx => currentAge >= dx.startAge && currentAge <= dx.endAge,
  );

  return {
    birthInfo,
    lunarInfo,
    mingGongBranch: mingGongBranch >= 0 ? mingGongBranch : 0,
    shenGongBranch: shenGongBranch >= 0 ? shenGongBranch : 0,
    wuxingJu,
    wuxingJuName,
    soulMaster,
    bodyMaster,
    ziweiPos,
    palaces,
    daXians,
    currentAge,
    currentDaXianIndex,
    methodology: {
      engine: 'iztro 2.5.x',
      profile: 'iztro 默认三合排盘配置；本命、限运和页面使用同一配置，不混入宫干自化或来因宫。',
      yearBoundary: '本命年界与流年换年沿用 iztro 默认 normal 口径（正月初一）；立春换年属于另一可选口径，本版本尚未开放切换。',
      leapMonth: '闰月采用 fixLeap=true 的十五日分月口径，十六日起按次月；后半月晚子按次日早子安星，保留原生日。',
      timeBasis: birthInfo.longitude !== undefined
        ? `${birthInfo.timeZone ? `保留出生地民用时刻与时区 ${birthInfo.timeZone}；` : ''}按时区标准经线与出生地经度差另算地方平太阳时；未计均时差，不宣称完整天文真太阳时。晚子时使用 iztro 独立索引，不重复换日。`
        : '未提供出生地时按北京时间排盘；晚子时使用 iztro 独立索引，不重复换日。',
      layers: '本命盘取本命星曜与生年四化；限运宫位与四化取 iztro horoscope。观察时刻按北京时间，年、月与虚岁以零点为界，晚子时的流日、流时宫位及四化均按次日早子。大限与流年保留动态曜，月、日、时细层不额外叠加流曜；合参时按由长至短的层级保留来源。',
      calculated: ['命宫、身宫与五行局', '主星、辅曜、杂曜与原始庙旺标签', '长生、博士、将前、岁前十二神', '本命、大限、流年、流月、流日与流时宫位及四化'],
      notCalculated: ['小限', '流分与流秒', '宫干自化与来因宫', '格局富贵贫贱评级', '具体事件与吉凶概率'],
    },
  };
}
