import type { BirthInfo } from '@/lib/ziwei/types';

export type ElementName = '木' | '火' | '土' | '金' | '水';
export type PillarKey = 'year' | 'month' | 'day' | 'time';
export type BaziElementBasis = 'four-pillars' | 'three-pillars-estimate';

export interface BaziBirthInfo extends BirthInfo {
  unknownTime?: boolean;
  targetYear?: number;
  targetMonth?: number;
  targetDay?: number;
  targetHour?: number;
  targetMinute?: number;
}

export interface BaziPillar {
  key: PillarKey;
  label: string;
  ganZhi: string;
  stem: string;
  branch: string;
  stemElement: ElementName;
  branchElement: ElementName;
  tenGodStem: string;
  tenGodBranch: string;
  tenGodBranches: string[];
  hiddenStems: string[];
  hiddenStemProfiles: BaziHiddenStem[];
  naYin: string;
  lifeStage: string;
  xunKong: string;
  isApproximate?: boolean;
}

export interface ElementBalance {
  name: ElementName;
  count: number;
  score: number;
  percent: number;
  tone: 'weak' | 'balanced' | 'strong';
}

export interface DayMasterProfile {
  stem: string;
  element: ElementName;
  yinYang: '阳' | '阴';
  title: string;
  description: string;
}

export interface BaziStructureEvidence {
  monthCommand: {
    branch: string;
    element: ElementName;
    mainStem: string;
    mainTenGod: string;
    season: string;
  };
  sameQiRoots: Array<{
    pillar: string;
    branch: string;
    stems: string[];
    exactStem: boolean;
  }>;
  peerStems: string[];
  resourceStems: string[];
  note: string;
}

export interface BaziMethodology {
  calendarEngine: string;
  pillarBoundary: string;
  dayBoundary: string;
  timeBasis: string;
  luckStart: string;
  calculated: string[];
  notCalculated: string[];
}

export interface BaziInsight {
  id: 'temperament' | 'career' | 'relationship' | 'timing';
  title: string;
  summary: string;
}

export interface GanZhiProfile {
  ganZhi: string;
  stem: string;
  branch: string;
  stemElement: ElementName;
  branchElement: ElementName;
  tenGodStem: string;
  tenGodBranch: string;
  hiddenStems: string[];
  tenGodBranches: string[];
  hiddenStemProfiles: BaziHiddenStem[];
  naYin: string;
}

export type BaziAuxiliaryPillarKey = 'dayun' | 'liunian' | 'liuyue' | 'liuri' | 'liushi';
export type BaziHiddenQi = '本气' | '中气' | '余气';
export type BaziLuckCurveDomain = 'overall' | 'career' | 'wealth' | 'relationship' | 'health';

export interface BaziHiddenStem {
  stem: string;
  tenGod: string;
  element: ElementName;
  qi: BaziHiddenQi;
  weight: number;
}

export interface BaziAuxiliaryPillar extends GanZhiProfile {
  key: BaziAuxiliaryPillarKey;
  lifeStage: string;
  label: string;
  subLabel: string;
  xunKong: string;
  isCurrent?: boolean;
}

export interface BaziDaYun extends GanZhiProfile {
  index: number;
  startYear: number;
  endYear: number;
  startAge: number;
  endAge: number;
  yearRange: string;
  ageRange: string;
  startDate: string;
  endDateExclusive: string;
  xun: string;
  xunKong: string;
  isBeforeStart: boolean;
  isCurrent: boolean;
}

export interface BaziAnnualFortune extends GanZhiProfile {
  year: number;
  age: number;
  xun: string;
  xunKong: string;
  daYunGanZhi: string;
}

export interface BaziMonthlyFortune extends GanZhiProfile {
  month: number;
  monthName: string;
  representativeYear: number;
  representativeMonth: number;
  representativeDay: number;
  xun: string;
  xunKong: string;
  annualGanZhi: string;
  isCurrent: boolean;
}

export interface BaziRelation {
  id: string;
  type: '天干合' | '地支合' | '地支冲' | '地支刑' | '地支害' | '地支破' | '地支三合' | '地支三会';
  tone: 'combine' | 'conflict' | 'pressure' | 'flow';
  title: string;
  participants: string[];
  pattern: string;
  note: string;
}

export interface BaziLuckCurvePoint {
  domain: BaziLuckCurveDomain;
  year: number;
  age: number;
  ganZhi: string;
  score: number;
  level: '低' | '平' | '高';
  tenGod: string;
  note: string;
  drivers: string[];
}

export type BaziLuckCurves = Record<BaziLuckCurveDomain, BaziLuckCurvePoint[]>;

export interface BaziTimingNote {
  id: string;
  label: string;
  ganZhi: string;
  tenGod: string;
  elementTone: string;
  theme: string;
  opportunity: string;
  caution: string;
  evidence: string[];
}

export interface BaziLuckInfo {
  direction: '顺行' | '逆行' | '待确认';
  startSolar: string;
  startAgeText: string;
  currentYear: number;
  currentMonth: number;
  currentDay: number;
  currentHour: number;
  currentMinute: number;
  observationNote?: string;
  currentDaYun?: BaziDaYun;
  currentAnnual?: BaziAnnualFortune;
  currentLiuYue?: BaziMonthlyFortune;
  currentLiuRi?: BaziAuxiliaryPillar;
  currentLiuShi?: BaziAuxiliaryPillar;
  daYuns: BaziDaYun[];
  annualFortunes: BaziAnnualFortune[];
  monthlyFortunes: BaziMonthlyFortune[];
  auxiliaryPillars: BaziAuxiliaryPillar[];
  currentDaYunNote?: BaziTimingNote;
  annualNotes: BaziTimingNote[];
  relations: BaziRelation[];
  luckCurve: BaziLuckCurvePoint[];
  luckCurves: BaziLuckCurves;
}

export interface BaziHealthFocus {
  element: ElementName;
  tone: ElementBalance['tone'];
  percent: number;
  note: string;
  rhythm: string;
}

export interface BaziHealthReference {
  title: string;
  summary: string;
  focus: BaziHealthFocus[];
  safetyNote: string;
}

export interface BaziSimilarCase {
  referenceId: string;
  referenceRevision: number;
  score: number;
  level: 'high' | 'moderate' | 'limited';
  scope: 'four-pillars' | 'three-pillars';
  breakdown: {
    pillarFit: number;
    elementFit: number;
    tenGodFit: number;
    monthCommandMatch: boolean;
  };
  candidatePillars: Array<{
    key: PillarKey;
    label: string;
    ganZhi: string;
    tenGodStem: string;
    tenGodBranch: string;
  }>;
  reasons: string[];
  differences: string[];
  warning?: string;
}

export interface BaziChart {
  birthInfo: BaziBirthInfo;
  solarText: string;
  lunarText: string;
  pillars: BaziPillar[];
  elements: ElementBalance[];
  elementBasis: BaziElementBasis;
  uncertaintyNotes: string[];
  dayMaster: DayMasterProfile;
  structureEvidence: BaziStructureEvidence;
  methodology: BaziMethodology;
  usefulElements: ElementName[];
  dominantElement: ElementName;
  missingElements: ElementName[];
  taiYuan: string;
  mingGong: string;
  shenGong: string;
  luck: BaziLuckInfo;
  healthReference: BaziHealthReference;
  summary: string;
  insights: BaziInsight[];
  safetyNote: string;
  similarCases?: BaziSimilarCase[];
}
