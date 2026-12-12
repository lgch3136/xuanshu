export interface BirthInfo {
  year: number;      // 出生地民用公历年
  month: number;     // 出生地民用公历月 (1-12)
  day: number;       // 出生地民用公历日
  hour: number;      // 紫微时辰索引：0=早子，1-11=丑至亥，12=晚子
  clockHour?: number;   // 出生地民用钟点
  clockMinute?: number; // 出生地民用分钟
  localMeanSolarYear?: number;   // 经度差校正后的地方平太阳日期
  localMeanSolarMonth?: number;
  localMeanSolarDay?: number;
  localMeanSolarHour?: number;
  localMeanSolarMinute?: number;
  unknownTime?: boolean; // true 时，子时只作计算占位，时柱相关结论需降级
  gender: 'male' | 'female';
  name?: string;
  province?: string;   // 出生省份
  city?: string;       // 出生城市
  longitude?: number;  // 出生地经度（仅用于地方平太阳时的经度差校正）
  timeZone?: string;   // IANA 出生时区；参考命例保留来源时区
  utcOffsetMinutes?: number; // 出生时刻采用的 UTC 偏移，用于历史时区与标准经线
  solarTermYear?: number;    // 同一出生瞬时换算到北京时间，供八字年/月节气边界
  solarTermMonth?: number;
  solarTermDay?: number;
  solarTermHour?: number;
  solarTermMinute?: number;
  referenceId?: string;
  referenceRevision?: number;
  sourceTimePrecision?: 'minute' | 'rounded' | 'hour' | 'range' | 'shichen' | 'unknown';
}

export interface LunarInfo {
  lunarYear: number;
  lunarMonth: number;    // 1-12，闰月另见 isLeapMonth
  lunarDay: number;
  yearStem: number;      // 0-9 (甲乙丙丁戊己庚辛壬癸)
  yearBranch: number;    // 0-11 (子丑寅卯辰巳午未申酉戌亥)
  isLeapMonth: boolean;
}

export type SiHua = '禄' | '权' | '科' | '忌';

export interface Star {
  name: string;
  type: 'major' | 'minor' | 'lucky' | 'sha';
  siHua?: SiHua;
  brightness?: 'bright' | 'normal' | 'dim';  // 庙旺利陷
  brightnessLabel?: string;                  // 原始庙旺得利平陷标记
  scope?: 'origin' | ZiweiTransitScope;
}

export type ZiweiTransitScope = 'daxian' | 'liunian' | 'liuyue' | 'liuri' | 'liushi';
export type ZiweiReadingScope = ZiweiTransitScope | 'hecan';

export interface ZiweiTransitPalace {
  branch: number;
  name: string;
  stars: Star[];
  jiangqian12?: string;
  suiqian12?: string;
}

export interface ZiweiTransitLayer {
  key: string;
  scope: ZiweiTransitScope;
  label: string;
  targetYear?: number;
  targetMonth?: number;
  targetDay?: number;
  targetHour?: number;
  targetMinute?: number;
  solarDate?: string;
  lunarDate?: string;
  timeLabel?: string;
  /** 晚子时流日、流时的起算公历日；solarDate 仍为用户选择的北京时间日期。 */
  dayAnchorDate?: string;
  startAge?: number;
  endAge?: number;
  startDate?: string;
  endDate?: string;
  nominalAge?: number;
  heavenlyStem: string;
  earthlyBranch: string;
  palaceBranch: number;
  siHua: Record<string, SiHua>;
  palaces: ZiweiTransitPalace[];
}

export interface SelfSihuaMark {
  siHua: SiHua;       // 禄/权/科/忌
  starName: string;   // 自化的星
}

export interface Palace {
  branch: number;      // 0-11 (地支索引)
  stem: number;        // 0-9 (天干索引)
  name: string;        // 宫名
  stars: Star[];
  originName?: string;
  viewScope?: ZiweiReadingScope;
  daxianName?: string;
  liunianName?: string;
  liuyueName?: string;
  liuriName?: string;
  liushiName?: string;
  transitLabel?: string;
  daXianAge?: [number, number];   // 大限年龄段
  isCurrentDaXian?: boolean;
  isMingGong?: boolean;
  isShenGong?: boolean;
  /** 可选飞星派宫干自化标记；当前主排盘流程不启用 */
  selfSihua?: SelfSihuaMark[];
  /** 对宫地支索引（永远 = (branch + 6) % 12） */
  oppositeBranch?: number;
  /** 是否空宫（无主星） */
  isEmpty?: boolean;
  /** 若为空宫，借自哪个宫的地支索引 = oppositeBranch */
  borrowedFromBranch?: number;
  /** 若为空宫，借自哪个宫名 */
  borrowedFromName?: string;
  /** 若为空宫，借到的对宫主星名列表（结构化数据，文案层不再需要从文本反查） */
  borrowedStars?: string[];
  /** 长生十二神 */
  changsheng12?: string;
  /** 博士十二神 */
  boshi12?: string;
  /** 将前十二神 */
  jiangqian12?: string;
  /** 岁前十二神 */
  suiqian12?: string;
}

export interface DaXianSiHua {
  stemIndex: number;
  stemName: string;
  lu: string;    // 化禄星名
  quan: string;  // 化权星名
  ke: string;    // 化科星名
  ji: string;    // 化忌星名
}

export interface DaXian {
  startAge: number;
  endAge: number;
  /** 农历年界对应的公历日期，YYYY-MM-DD，两端均含；旧盘可能未提供。 */
  startDate?: string;
  endDate?: string;
  palaceBranch: number;
  palaceName: string;
  stemIndex?: number;    // 大限宫的天干索引（用于大限四化）
  stemName?: string;
  siHua?: DaXianSiHua;   // 该大限四化（基于宫干）
}

export interface ZiweiMethodology {
  engine: string;
  profile: string;
  yearBoundary: string;
  leapMonth: string;
  timeBasis: string;
  layers: string;
  calculated: string[];
  notCalculated: string[];
}

export interface ZiweiChart {
  birthInfo: BirthInfo;
  lunarInfo: LunarInfo;
  mingGongBranch: number;    // 命宫地支
  shenGongBranch: number;    // 身宫地支
  wuxingJu: number;          // 五行局 (2,3,4,5,6)
  wuxingJuName: string;      // e.g. '水二局'
  soulMaster: string;        // 命主
  bodyMaster: string;        // 身主
  ziweiPos: number;          // 紫微星位置
  palaces: Palace[];         // 本命沿用 iztro 寅宫起序，按 branch 而非数组下标与运限对齐
  daXians: DaXian[];
  currentAge: number;
  currentDaXianIndex: number;
  methodology: ZiweiMethodology;
}
