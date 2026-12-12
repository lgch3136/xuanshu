import { createZiweiAstrolabe, getDaXianDates, mapStarType } from './algorithm';
import { BRANCHES } from './constants';
import {
  formatZiweiTargetDate,
  formatZiweiTargetTime,
  getDaXianYearRange,
  getZiweiTargetHourIndex,
  isBeforeZiweiBirth,
  isValidZiweiTargetMoment,
  MAX_LIUNIAN_YEAR,
  MIN_LIUNIAN_YEAR,
  resolveZiweiAge,
} from './time-navigation';
import type { ZiweiTargetMoment } from './time-navigation';
import type {
  BirthInfo,
  SiHua,
  Star,
  ZiweiTransitLayer,
  ZiweiTransitPalace,
  ZiweiTransitScope,
} from './types';

type IztroAstrolabe = ReturnType<typeof createZiweiAstrolabe>['astrolabe'];
type IztroHoroscope = ReturnType<IztroAstrolabe['horoscope']>;
type IztroHoroscopeItem = IztroHoroscope['decadal'];
type IztroYearlyDecStars = IztroHoroscope['yearly']['yearlyDecStar'];

export type ZiweiTransitRequest =
  | { scope: 'daxian'; startAge: number; endAge?: number }
  | {
      scope: 'liunian';
      targetYear: number;
      targetMonth?: number;
      targetDay?: number;
      targetHour?: number;
      targetMinute?: number;
    }
  | ({ scope: 'liuyue' | 'liuri' | 'liushi' } & ZiweiTargetMoment);

const SI_HUA_ORDER: SiHua[] = ['禄', '权', '科', '忌'];

function transitDate(year: number): string {
  // A mid-year date avoids mapping a calendar-year request to the prior lunar year.
  return `${year}-7-1`;
}

function validateObservation(birth: BirthInfo, target: ZiweiTargetMoment, label: string) {
  if (!isValidZiweiTargetMoment(target)) throw new RangeError(`${label}时刻超出支持范围`);
  if (isBeforeZiweiBirth(birth, target)) throw new RangeError(`${label}观察时刻不能早于出生时刻`);
}

function toSiHua(mutagen: readonly string[]): Record<string, SiHua> {
  if (mutagen.length !== SI_HUA_ORDER.length) {
    throw new Error('限运四化数据不完整');
  }

  return mutagen.reduce<Record<string, SiHua>>((result, starName, index) => {
    result[String(starName)] = SI_HUA_ORDER[index];
    return result;
  }, {});
}

function toTransitStar(
  star: NonNullable<IztroHoroscopeItem['stars']>[number][number],
  scope: ZiweiTransitScope,
): Star {
  return {
    name: String(star.name),
    type: mapStarType(String(star.name), String(star.type)),
    scope,
  };
}

function toBranch(earthlyBranch: string): number {
  const branch = BRANCHES.indexOf(earthlyBranch);
  if (branch < 0) throw new Error(`无法识别限运地支：${earthlyBranch}`);
  return branch;
}

function buildPalaces(
  astrolabe: IztroAstrolabe,
  item: IztroHoroscopeItem,
  scope: ZiweiTransitScope,
  yearlyDecStars?: IztroYearlyDecStars,
): ZiweiTransitPalace[] {
  const includeTransitStars = scope === 'daxian' || scope === 'liunian';
  if (
    item.palaceNames.length !== astrolabe.palaces.length ||
    (item.stars && item.stars.length !== astrolabe.palaces.length) ||
    (yearlyDecStars && (
      yearlyDecStars.jiangqian12.length !== astrolabe.palaces.length ||
      yearlyDecStars.suiqian12.length !== astrolabe.palaces.length
    ))
  ) {
    throw new Error('限运十二宫数据不完整');
  }

  const palaces = astrolabe.palaces.map((originPalace, index): ZiweiTransitPalace => ({
    branch: toBranch(String(originPalace.earthlyBranch)),
    name: String(item.palaceNames[index]),
    // iztro 的专业口径以大限、流年流曜为主；月、日、时只取宫位轮转和四化。
    stars: includeTransitStars
      ? (item.stars?.[index] ?? []).map(star => toTransitStar(star, scope))
      : [],
    ...(yearlyDecStars ? {
      jiangqian12: String(yearlyDecStars.jiangqian12[index]),
      suiqian12: String(yearlyDecStars.suiqian12[index]),
    } : {}),
  }));

  if (new Set(palaces.map(palace => palace.branch)).size !== 12) {
    throw new Error('限运十二宫地支重复');
  }
  if (palaces.filter(palace => palace.name === '命宫').length !== 1) {
    throw new Error('限运命宫数据不完整');
  }

  return palaces.sort((left, right) => left.branch - right.branch);
}

function buildLayer(
  item: IztroHoroscopeItem,
  astrolabe: IztroAstrolabe,
  scope: ZiweiTransitScope,
  yearlyDecStars?: IztroYearlyDecStars,
): Pick<
  ZiweiTransitLayer,
  'heavenlyStem' | 'earthlyBranch' | 'palaceBranch' | 'siHua' | 'palaces'
> {
  const palaces = buildPalaces(astrolabe, item, scope, yearlyDecStars);
  const mingPalace = palaces.find(palace => palace.name === '命宫');
  if (!mingPalace) throw new Error('限运命宫数据缺失');

  return {
    heavenlyStem: String(item.heavenlyStem),
    earthlyBranch: String(item.earthlyBranch),
    palaceBranch: mingPalace.branch,
    siHua: toSiHua(item.mutagen),
    palaces,
  };
}

export function generateDaXianTransitLayer(
  birthInfo: BirthInfo,
  startAge: number,
  requestedEndAge?: number,
): ZiweiTransitLayer {
  if (!Number.isInteger(startAge) || (requestedEndAge !== undefined && !Number.isInteger(requestedEndAge))) {
    throw new RangeError('大限年龄格式不正确');
  }

  const { astrolabe, lunarInfo } = createZiweiAstrolabe(birthInfo);
  const sourcePalace = astrolabe.palaces.find(palace => palace.decadal.range[0] === startAge);
  if (!sourcePalace) throw new RangeError('找不到对应的大限');

  const [officialStartAge, officialEndAge] = sourcePalace.decadal.range;
  if (requestedEndAge !== undefined && requestedEndAge !== officialEndAge) {
    throw new RangeError('大限年龄区间与命盘不符');
  }

  const [startYear, endYear] = getDaXianYearRange(
    lunarInfo.lunarYear,
    officialStartAge,
    officialEndAge,
  );
  const horoscope = astrolabe.horoscope(transitDate(startYear), birthInfo.hour);
  if (
    horoscope.age.nominalAge !== officialStartAge ||
    horoscope.decadal.heavenlyStem !== sourcePalace.decadal.heavenlyStem ||
    horoscope.decadal.earthlyBranch !== sourcePalace.decadal.earthlyBranch
  ) {
    throw new Error('大限运限数据与命盘区间不符');
  }

  return {
    key: `daxian:${officialStartAge}-${officialEndAge}`,
    scope: 'daxian',
    label: `${officialStartAge}–${officialEndAge}岁大限 · 农历${startYear}–${endYear}年`,
    startAge: officialStartAge,
    endAge: officialEndAge,
    ...getDaXianDates(lunarInfo.lunarYear, officialStartAge, officialEndAge),
    ...buildLayer(horoscope.decadal, astrolabe, 'daxian'),
  };
}

export function generateLiunianTransitLayer(
  birthInfo: BirthInfo,
  target: number | ZiweiTargetMoment,
): ZiweiTransitLayer {
  const targetYear = typeof target === 'number' ? target : target.year;
  if (
    !Number.isInteger(targetYear) ||
    targetYear < MIN_LIUNIAN_YEAR ||
    (typeof target === 'number' && targetYear < birthInfo.year) ||
    targetYear > MAX_LIUNIAN_YEAR
  ) {
    throw new RangeError('流年超出支持范围');
  }

  const exactTarget = typeof target === 'number' ? null : target;
  if (exactTarget) validateObservation(birthInfo, exactTarget, '流年');
  const { astrolabe } = createZiweiAstrolabe(birthInfo);
  const solarDate = exactTarget ? formatZiweiTargetDate(exactTarget) : transitDate(targetYear);
  const horoscope = astrolabe.horoscope(
    solarDate,
    exactTarget ? getZiweiTargetHourIndex(exactTarget.hour) : birthInfo.hour,
  );
  const nominalAge = exactTarget
    ? resolveZiweiAge(horoscope.age.nominalAge, birthInfo, exactTarget)
    : horoscope.age.nominalAge;

  return {
    key: exactTarget
      ? `liunian:${solarDate}:${formatZiweiTargetTime(exactTarget)}`
      : `liunian:${targetYear}`,
    scope: 'liunian',
    label: exactTarget
      ? `${solarDate}所在流年 · 虚岁${nominalAge}`
      : `${targetYear}年流年 · 虚岁${nominalAge}`,
    targetYear,
    ...(exactTarget ? {
      targetMonth: exactTarget.month,
      targetDay: exactTarget.day,
      targetHour: exactTarget.hour,
      targetMinute: exactTarget.minute,
      solarDate,
      lunarDate: horoscope.lunarDate,
      timeLabel: formatZiweiTargetTime(exactTarget),
    } : {}),
    nominalAge,
    ...buildLayer(
      horoscope.yearly,
      astrolabe,
      'liunian',
      horoscope.yearly.yearlyDecStar,
    ),
  };
}

const TIMED_SCOPE_LABEL: Record<'liuyue' | 'liuri' | 'liushi', string> = {
  liuyue: '流月',
  liuri: '流日',
  liushi: '流时',
};

function generateTimedTransitLayer(
  birthInfo: BirthInfo,
  scope: 'liuyue' | 'liuri' | 'liushi',
  target: ZiweiTargetMoment,
): ZiweiTransitLayer {
  validateObservation(birthInfo, target, TIMED_SCOPE_LABEL[scope]);

  const { astrolabe } = createZiweiAstrolabe(birthInfo);
  const solarDate = formatZiweiTargetDate(target);
  const horoscope = astrolabe.horoscope(solarDate, getZiweiTargetHourIndex(target.hour));
  // iztro 晚子时的日干支已前进，日宫仍按原农历日排。日、时宫位与四化
  // 一起按次日早子取；年、月、虚岁及展示日期仍在北京时间零点换日。
  const dayAnchorDate = target.hour === 23 && scope !== 'liuyue'
    ? new Date(Date.UTC(target.year, target.month - 1, target.day + 1)).toISOString().slice(0, 10)
    : undefined;
  const dayHoroscope = dayAnchorDate ? astrolabe.horoscope(dayAnchorDate, 0) : horoscope;
  const item = scope === 'liuyue' ? horoscope.monthly : scope === 'liuri' ? dayHoroscope.daily : dayHoroscope.hourly;
  const timeText = formatZiweiTargetTime(target);
  const hourBranch = dayHoroscope.hourly.earthlyBranch;
  const label = scope === 'liuyue'
    ? `${horoscope.lunarDate}流月 · ${solarDate}定位`
    : scope === 'liuri'
    ? `${solarDate}流日 · ${horoscope.lunarDate}`
    : `${solarDate} ${timeText}流时 · ${hourBranch}时`;

  return {
    key: `${scope}:${solarDate}:${timeText}`,
    scope,
    label: dayAnchorDate ? `${label}（晚子按次日）` : label,
    targetYear: target.year,
    targetMonth: target.month,
    targetDay: target.day,
    targetHour: target.hour,
    targetMinute: target.minute,
    solarDate,
    lunarDate: horoscope.lunarDate,
    timeLabel: `${timeText} · ${hourBranch}时`,
    ...(dayAnchorDate ? { dayAnchorDate } : {}),
    nominalAge: resolveZiweiAge(horoscope.age.nominalAge, birthInfo, target),
    ...buildLayer(item, astrolabe, scope),
  };
}

export function generateLiuyueTransitLayer(
  birthInfo: BirthInfo,
  target: ZiweiTargetMoment,
): ZiweiTransitLayer {
  return generateTimedTransitLayer(birthInfo, 'liuyue', target);
}

export function generateLiuriTransitLayer(
  birthInfo: BirthInfo,
  target: ZiweiTargetMoment,
): ZiweiTransitLayer {
  return generateTimedTransitLayer(birthInfo, 'liuri', target);
}

export function generateLiushiTransitLayer(
  birthInfo: BirthInfo,
  target: ZiweiTargetMoment,
): ZiweiTransitLayer {
  return generateTimedTransitLayer(birthInfo, 'liushi', target);
}

export function generateZiweiTransitLayer(
  birthInfo: BirthInfo,
  request: ZiweiTransitRequest,
): ZiweiTransitLayer {
  if (request.scope === 'daxian') {
    return generateDaXianTransitLayer(birthInfo, request.startAge, request.endAge);
  }
  if (request.scope === 'liunian') {
    const parts = [request.targetMonth, request.targetDay, request.targetHour, request.targetMinute];
    if (parts.every(value => value === undefined)) return generateLiunianTransitLayer(birthInfo, request.targetYear);
    if (!parts.every(Number.isInteger)) throw new RangeError('流年时刻不完整');
    return generateLiunianTransitLayer(birthInfo, {
      year: request.targetYear,
      month: request.targetMonth as number,
      day: request.targetDay as number,
      hour: request.targetHour as number,
      minute: request.targetMinute as number,
    });
  }
  return generateTimedTransitLayer(birthInfo, request.scope, request);
}
