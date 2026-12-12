import type { BirthInfo } from '@/lib/ziwei/types';

export type FamousEvidenceKind =
  | 'official_record'
  | 'self_report'
  | 'reliable_biography'
  | 'reliable_date_only'
  | 'internet_rumor'
  | 'rectification';

export type FamousBirthPrecision = 'minute' | 'rounded' | 'hour' | 'range' | 'shichen' | 'unknown';

export interface FamousReferenceEvidence {
  fields: Array<'date' | 'time' | 'place' | 'gender'>;
  kind: FamousEvidenceKind;
  title: string;
  publisher: string;
  url: string;
  archiveUrl?: string;
  citationNote: string;
}

export interface FamousReference {
  id: string;
  revision: number;
  name: string;
  aliases: string[];
  categories: Array<'商业' | '文艺' | '历史' | '体育' | '科技'>;
  gender: 'male' | 'female';
  description: string;
  birth: {
    localDate: string;
    localTime?: string;
    precision: FamousBirthPrecision;
    place: {
      label: string;
      countryCode: string;
      latitude: number;
      longitude: number;
    };
    timeZone: string;
    recordedUtcOffsetMinutes?: number;
  };
  evidence: FamousReferenceEvidence[];
  editorial: {
    status: 'verified' | 'date-only' | 'conflicted' | 'excluded';
    reviewedAt: string;
  };
}

export interface CanonicalReferenceBirth {
  referenceId: string;
  referenceRevision: number;
  name: string;
  gender: 'male' | 'female';
  precision: FamousBirthPrecision;
  sourceLocal: { year: number; month: number; day: number; hour?: number; minute?: number };
  utcInstant?: string;
  beijingCivil?: { year: number; month: number; day: number; hour: number; minute: number };
  localMeanSolar?: { year: number; month: number; day: number; hour: number; minute: number };
  ziweiHourIndex?: number;
  /** Offset for a date-only calculation, not evidence of a recorded instant. */
  estimatedUtcOffsetMinutes?: number;
  unknownTime: boolean;
}

const REVIEWED_AT = '2026-07-13';
const AA_REVIEWED_AT = '2026-12-12';

export const FAMOUS_REFERENCES: FamousReference[] = [
  {
    id: 'steve-jobs', revision: 1, name: '史蒂夫·乔布斯', aliases: ['Steve Jobs', '乔布斯'], categories: ['科技', '商业'], gender: 'male',
    description: '苹果公司联合创始人',
    birth: { localDate: '1955-02-24', localTime: '19:15', precision: 'minute', place: { label: '美国·旧金山', countryCode: 'US', latitude: 37.7749, longitude: -122.4194 }, timeZone: 'America/Los_Angeles', recordedUtcOffsetMinutes: -480 },
    evidence: [{ fields: ['date', 'time', 'place', 'gender'], kind: 'official_record', title: 'Steve Jobs birth data', publisher: 'Astro-Databank', url: 'https://www.astro.com/adbvip/adbvip_02_24.htm', citationNote: '资料页标注 BC/BR in hand、Rodden AA；出生证记录 1955-02-24 19:15，旧金山。' }],
    editorial: { status: 'verified', reviewedAt: REVIEWED_AT },
  },
  {
    id: 'bruce-lee', revision: 1, name: '李小龙', aliases: ['Bruce Lee'], categories: ['文艺', '体育'], gender: 'male',
    description: '武术家、演员与导演',
    birth: { localDate: '1940-11-27', localTime: '07:12', precision: 'minute', place: { label: '美国·旧金山', countryCode: 'US', latitude: 37.7749, longitude: -122.4194 }, timeZone: 'America/Los_Angeles', recordedUtcOffsetMinutes: -480 },
    evidence: [{ fields: ['date', 'time', 'place', 'gender'], kind: 'official_record', title: 'Lee, Bruce', publisher: 'Astro-Databank', url: 'https://www.astro.com/astro-databank/Lee%2C_Bruce', citationNote: '资料页记录出生证副本，时间 07:12，旧金山。' }],
    editorial: { status: 'verified', reviewedAt: REVIEWED_AT },
  },
  {
    id: 'barack-obama', revision: 1, name: '贝拉克·奥巴马', aliases: ['Barack Obama', '奥巴马'], categories: ['历史'], gender: 'male',
    description: '美国第 44 任总统',
    birth: { localDate: '1961-08-04', localTime: '19:24', precision: 'minute', place: { label: '美国·檀香山', countryCode: 'US', latitude: 21.3069, longitude: -157.8583 }, timeZone: 'Pacific/Honolulu', recordedUtcOffsetMinutes: -600 },
    evidence: [{ fields: ['date', 'time', 'place', 'gender'], kind: 'official_record', title: 'President Obama’s Long Form Birth Certificate', publisher: 'The White House (archive)', url: 'https://obamawhitehouse.archives.gov/blog/2011/04/27/president-obamas-long-form-birth-certificate', citationNote: '白宫档案公开长表出生证明；记录 1961-08-04 19:24，Honolulu。' }],
    editorial: { status: 'verified', reviewedAt: REVIEWED_AT },
  },
  {
    id: 'elon-musk', revision: 1, name: '埃隆·马斯克', aliases: ['Elon Musk', '马斯克'], categories: ['科技', '商业'], gender: 'male',
    description: '企业家与工程项目发起人',
    birth: { localDate: '1971-06-28', localTime: '07:30', precision: 'minute', place: { label: '南非·比勒陀利亚', countryCode: 'ZA', latitude: -25.7479, longitude: 28.2293 }, timeZone: 'Africa/Johannesburg', recordedUtcOffsetMinutes: 120 },
    evidence: [{ fields: ['date', 'time', 'place', 'gender'], kind: 'reliable_biography', title: 'Musk, Elon - source notes', publisher: 'Astro-Databank / Walter Isaacson biography', url: 'https://www.astro.com/astro-databank/Musk%2C_Elon', citationNote: '来源注引 Walter Isaacson 2023 年传记：1971-06-28 07:30。证据为可靠传记，不等同出生证。' }],
    editorial: { status: 'verified', reviewedAt: REVIEWED_AT },
  },
  {
    id: 'yao-ming', revision: 1, name: '姚明', aliases: ['Yao Ming'], categories: ['体育'], gender: 'male',
    description: '篮球运动员与体育管理者',
    birth: { localDate: '1980-09-12', localTime: '19:00', precision: 'rounded', place: { label: '中国·上海', countryCode: 'CN', latitude: 31.2304, longitude: 121.4737 }, timeZone: 'Asia/Shanghai', recordedUtcOffsetMinutes: 480 },
    evidence: [{ fields: ['date', 'time', 'place', 'gender'], kind: 'reliable_biography', title: 'The Creation of Yao Ming', publisher: 'TIME', url: 'https://time.com/archive/6675385/the-creation-of-yao-ming/', citationNote: '报道写作“晚上 7 点刚过”；19:00 只是约时代表值，页面必须保留“约时”标签。' }],
    editorial: { status: 'verified', reviewedAt: REVIEWED_AT },
  },
  {
    id: 'faye-wong', revision: 1, name: '王菲', aliases: ['Faye Wong'], categories: ['文艺'], gender: 'female',
    description: '歌手与演员',
    birth: { localDate: '1969-08-08', precision: 'unknown', place: { label: '中国·北京', countryCode: 'CN', latitude: 39.9042, longitude: 116.4074 }, timeZone: 'Asia/Shanghai', recordedUtcOffsetMinutes: 480 },
    evidence: [{ fields: ['date', 'place', 'gender'], kind: 'reliable_date_only', title: 'Faye Wong biography', publisher: 'Universal Music Japan', url: 'https://www.universal-music.co.jp/faye-wong/biography/', citationNote: '唱片公司传记支持出生日期与北京出生；未提供出生时刻。' }],
    editorial: { status: 'date-only', reviewedAt: REVIEWED_AT },
  },
  {
    id: 'albert-einstein', revision: 1, name: '阿尔伯特·爱因斯坦', aliases: ['Albert Einstein', '爱因斯坦'], categories: ['科技', '历史'], gender: 'male',
    description: '理论物理学家、诺贝尔物理学奖得主',
    birth: { localDate: '1879-03-14', precision: 'unknown', place: { label: '德国·乌尔姆', countryCode: 'DE', latitude: 48.4011, longitude: 9.9876 }, timeZone: 'Europe/Berlin' },
    evidence: [{ fields: ['date', 'place', 'gender'], kind: 'reliable_date_only', title: 'Albert Einstein – Facts', publisher: 'Nobel Prize', url: 'https://www.nobelprize.org/prizes/physics/1921/einstein/facts/', citationNote: '诺贝尔奖资料支持 1879-03-14 生于德国乌尔姆；未采用网络流传出生时刻。' }],
    editorial: { status: 'date-only', reviewedAt: REVIEWED_AT },
  },
  {
    id: 'marie-curie', revision: 1, name: '玛丽·居里', aliases: ['Marie Curie', '居里夫人'], categories: ['科技', '历史'], gender: 'female',
    description: '物理学家、化学家，两度获得诺贝尔奖',
    birth: { localDate: '1867-11-07', precision: 'unknown', place: { label: '波兰·华沙', countryCode: 'PL', latitude: 52.2297, longitude: 21.0122 }, timeZone: 'Europe/Warsaw' },
    evidence: [{ fields: ['date', 'place', 'gender'], kind: 'reliable_date_only', title: 'Marie Curie – Facts', publisher: 'Nobel Prize', url: 'https://www.nobelprize.org/prizes/chemistry/1911/marie-curie/', citationNote: '诺贝尔奖资料支持 1867-11-07 生于华沙；未提供可核对出生时刻。' }],
    editorial: { status: 'date-only', reviewedAt: REVIEWED_AT },
  },
  {
    id: 'alan-turing', revision: 1, name: '艾伦·图灵', aliases: ['Alan Turing', '图灵'], categories: ['科技', '历史'], gender: 'male',
    description: '数学家、计算机科学先驱',
    birth: { localDate: '1912-06-23', precision: 'unknown', place: { label: '英国·伦敦帕丁顿', countryCode: 'GB', latitude: 51.5154, longitude: -0.1755 }, timeZone: 'Europe/London' },
    evidence: [{ fields: ['date', 'place', 'gender'], kind: 'reliable_biography', title: 'Alan Turing: The Enigma', publisher: 'Andrew Hodges', url: 'https://www.turing.org.uk/index.html', citationNote: '图灵传记作者资料支持 1912-06-23 生于伦敦帕丁顿；未录入未经出生记录复核的时刻。' }],
    editorial: { status: 'date-only', reviewedAt: REVIEWED_AT },
  },
  {
    id: 'katherine-johnson', revision: 1, name: '凯瑟琳·约翰逊', aliases: ['Katherine Johnson'], categories: ['科技', '历史'], gender: 'female',
    description: '美国国家航空航天局数学家',
    birth: { localDate: '1918-08-26', precision: 'unknown', place: { label: '美国·白硫磺泉', countryCode: 'US', latitude: 37.7965, longitude: -80.2976 }, timeZone: 'America/New_York' },
    evidence: [{ fields: ['date', 'place', 'gender'], kind: 'reliable_date_only', title: 'Katherine Johnson Biography', publisher: 'NASA', url: 'https://www.nasa.gov/centers-and-facilities/langley/katherine-johnson-biography/', citationNote: 'NASA 资料支持 1918-08-26 生于西弗吉尼亚州白硫磺泉；未提供出生时刻。' }],
    editorial: { status: 'date-only', reviewedAt: REVIEWED_AT },
  },
  {
    id: 'nelson-mandela', revision: 1, name: '纳尔逊·曼德拉', aliases: ['Nelson Mandela', '曼德拉'], categories: ['历史'], gender: 'male',
    description: '南非前总统、诺贝尔和平奖得主',
    birth: { localDate: '1918-07-18', precision: 'unknown', place: { label: '南非·姆韦佐', countryCode: 'ZA', latitude: -31.953, longitude: 28.516 }, timeZone: 'Africa/Johannesburg' },
    evidence: [{ fields: ['date', 'place', 'gender'], kind: 'reliable_biography', title: 'Biography of Nelson Mandela', publisher: 'Nelson Mandela Foundation', url: 'https://www.nelsonmandela.org/biography', citationNote: '曼德拉基金会资料支持 1918-07-18 生于东开普省姆韦佐；未提供出生时刻。' }],
    editorial: { status: 'date-only', reviewedAt: REVIEWED_AT },
  },
  {
    id: 'martin-luther-king-jr', revision: 1, name: '马丁·路德·金', aliases: ['Martin Luther King Jr.', 'MLK'], categories: ['历史'], gender: 'male',
    description: '美国民权运动领袖、诺贝尔和平奖得主',
    birth: { localDate: '1929-01-15', precision: 'unknown', place: { label: '美国·亚特兰大', countryCode: 'US', latitude: 33.749, longitude: -84.388 }, timeZone: 'America/New_York' },
    evidence: [{ fields: ['date', 'place', 'gender'], kind: 'reliable_date_only', title: 'Dr. Martin Luther King, Jr.', publisher: 'U.S. National Park Service', url: 'https://www.nps.gov/people/martinlutherkingjr.htm', citationNote: '美国国家公园管理局资料支持 1929-01-15 生于亚特兰大；未提供出生时刻。' }],
    editorial: { status: 'date-only', reviewedAt: REVIEWED_AT },
  },
  {
    id: 'tu-youyou', revision: 1, name: '屠呦呦', aliases: ['Tu Youyou'], categories: ['科技', '历史'], gender: 'female',
    description: '药学家、诺贝尔生理学或医学奖得主',
    birth: { localDate: '1930-12-30', precision: 'unknown', place: { label: '中国·宁波', countryCode: 'CN', latitude: 29.8683, longitude: 121.544 }, timeZone: 'Asia/Shanghai' },
    evidence: [{ fields: ['date', 'place', 'gender'], kind: 'self_report', title: 'Tu Youyou – Biographical', publisher: 'Nobel Prize', url: 'https://www.nobelprize.org/prizes/medicine/2015/tu/biographical/', citationNote: '诺贝尔奖自传页载本人自述 1930-12-30 生于宁波；未提供出生时刻。' }],
    editorial: { status: 'date-only', reviewedAt: REVIEWED_AT },
  },
  {
    id: 'toyo-ito', revision: 1, name: '伊东丰雄', aliases: ['Toyo Ito'], categories: ['文艺'], gender: 'male',
    description: '日本建筑师、普利兹克奖得主',
    birth: { localDate: '1941-06-01', precision: 'unknown', place: { label: '韩国·首尔', countryCode: 'KR', latitude: 37.5665, longitude: 126.978 }, timeZone: 'Asia/Seoul' },
    evidence: [{ fields: ['date', 'place', 'gender'], kind: 'reliable_biography', title: 'Biography: Toyo Ito', publisher: 'The Pritzker Architecture Prize', url: 'https://www.pritzkerprize.com/biography-toyo-ito', citationNote: '普利兹克奖传记支持 1941-06-01 生于当时称京城的首尔；未提供出生时刻。' }],
    editorial: { status: 'date-only', reviewedAt: REVIEWED_AT },
  },
  {
    id: 'mo-yan', revision: 1, name: '莫言', aliases: ['Mo Yan', '管谟业'], categories: ['文艺'], gender: 'male',
    description: '作家、诺贝尔文学奖得主',
    birth: { localDate: '1956-03-25', precision: 'unknown', place: { label: '中国·高密', countryCode: 'CN', latitude: 36.3833, longitude: 119.75 }, timeZone: 'Asia/Shanghai' },
    evidence: [{ fields: ['date', 'place', 'gender'], kind: 'self_report', title: 'Mo Yan – Biographical', publisher: 'Nobel Prize', url: 'https://www.nobelprize.org/prizes/literature/2012/yan/biographical/', citationNote: '诺贝尔奖自传页载本人自述 1956-03-25 生于山东高密；未提供出生时刻。' }],
    editorial: { status: 'date-only', reviewedAt: REVIEWED_AT },
  },
  {
    id: 'michael-jordan', revision: 1, name: '迈克尔·乔丹', aliases: ['Michael Jordan', '乔丹'], categories: ['体育'], gender: 'male',
    description: '篮球运动员',
    birth: { localDate: '1963-02-17', precision: 'unknown', place: { label: '美国·纽约布鲁克林', countryCode: 'US', latitude: 40.6782, longitude: -73.9442 }, timeZone: 'America/New_York' },
    evidence: [{ fields: ['date', 'place', 'gender'], kind: 'reliable_date_only', title: 'Michael Jordan profile', publisher: 'NBA', url: 'https://www.nba.com/player/893/michael-jordan/profile', citationNote: 'NBA 官方资料支持 1963-02-17 出生，联盟人物资料说明其出生于布鲁克林；未提供出生时刻。' }],
    editorial: { status: 'date-only', reviewedAt: REVIEWED_AT },
  },
  {
    id: 'lionel-messi', revision: 1, name: '利昂内尔·梅西', aliases: ['Lionel Messi', 'Leo Messi', '梅西'], categories: ['体育'], gender: 'male',
    description: '足球运动员',
    birth: { localDate: '1987-06-24', precision: 'unknown', place: { label: '阿根廷·罗萨里奥', countryCode: 'AR', latitude: -32.9587, longitude: -60.6939 }, timeZone: 'America/Argentina/Cordoba' },
    evidence: [{ fields: ['date', 'place', 'gender'], kind: 'reliable_date_only', title: 'Lionel Andrés Messi Cuccitini', publisher: 'FC Barcelona Players', url: 'https://players.fcbarcelona.com/en/player/548-messi-lionel-andres-messi-cuccitini', citationNote: '巴塞罗那俱乐部球员资料支持 1987-06-24 生于阿根廷罗萨里奥；未提供出生时刻。' }],
    editorial: { status: 'date-only', reviewedAt: REVIEWED_AT },
  },
  {
    id: 'malala-yousafzai', revision: 1, name: '马拉拉·优素福扎伊', aliases: ['Malala Yousafzai', '马拉拉'], categories: ['历史'], gender: 'female',
    description: '教育活动者、诺贝尔和平奖得主',
    birth: { localDate: '1997-07-12', precision: 'unknown', place: { label: '巴基斯坦·明戈拉', countryCode: 'PK', latitude: 34.7717, longitude: 72.36 }, timeZone: 'Asia/Karachi' },
    evidence: [{ fields: ['date', 'place', 'gender'], kind: 'reliable_date_only', title: 'Malala Yousafzai – Facts', publisher: 'Nobel Prize', url: 'https://www.nobelprize.org/prizes/peace/2014/yousafzai/facts/', citationNote: '诺贝尔奖资料支持 1997-07-12 生于巴基斯坦明戈拉；未提供出生时刻。' }],
    editorial: { status: 'date-only', reviewedAt: REVIEWED_AT },
  },
  {
    id: 'ernest-hemingway', revision: 1, name: '欧内斯特·海明威', aliases: ['Ernest Hemingway', '海明威'], categories: ['文艺', '历史'], gender: 'male',
    description: '作家、诺贝尔文学奖得主',
    birth: { localDate: '1899-07-21', precision: 'unknown', place: { label: '美国·伊利诺伊州橡树园', countryCode: 'US', latitude: 41.885, longitude: -87.7845 }, timeZone: 'America/Chicago' },
    evidence: [{ fields: ['date', 'place', 'gender'], kind: 'reliable_date_only', title: 'Ernest Hemingway – Facts', publisher: 'Nobel Prize', url: 'https://www.nobelprize.org/prizes/literature/1954/hemingway/facts/', citationNote: '诺贝尔奖资料支持 1899-07-21 生于美国伊利诺伊州橡树园；未提供出生时刻。' }],
    editorial: { status: 'date-only', reviewedAt: REVIEWED_AT },
  },
  {
    id: 'richard-feynman', revision: 1, name: '理查德·费曼', aliases: ['Richard Feynman', '费曼'], categories: ['科技', '历史'], gender: 'male',
    description: '理论物理学家、诺贝尔物理学奖得主',
    birth: { localDate: '1918-05-11', precision: 'unknown', place: { label: '美国·纽约', countryCode: 'US', latitude: 40.7128, longitude: -74.006 }, timeZone: 'America/New_York' },
    evidence: [{ fields: ['date', 'place', 'gender'], kind: 'reliable_date_only', title: 'Richard P. Feynman – Facts', publisher: 'Nobel Prize', url: 'https://www.nobelprize.org/prizes/physics/1965/feynman/facts/', citationNote: '诺贝尔奖资料支持 1918-05-11 生于纽约；未提供出生时刻。' }],
    editorial: { status: 'date-only', reviewedAt: REVIEWED_AT },
  },
  {
    id: 'gabriel-garcia-marquez', revision: 1, name: '加西亚·马尔克斯', aliases: ['Gabriel García Márquez', 'Gabriel Garcia Marquez', '马尔克斯'], categories: ['文艺', '历史'], gender: 'male',
    description: '作家、诺贝尔文学奖得主',
    birth: { localDate: '1927-03-06', precision: 'unknown', place: { label: '哥伦比亚·阿拉卡塔卡', countryCode: 'CO', latitude: 10.5919, longitude: -74.1898 }, timeZone: 'America/Bogota' },
    evidence: [{ fields: ['date', 'place', 'gender'], kind: 'reliable_date_only', title: 'Gabriel García Márquez – Facts', publisher: 'Nobel Prize', url: 'https://www.nobelprize.org/prizes/literature/1982/marquez/facts/', citationNote: '诺贝尔奖资料支持 1927-03-06 生于哥伦比亚阿拉卡塔卡；未提供出生时刻。' }],
    editorial: { status: 'date-only', reviewedAt: REVIEWED_AT },
  },
  {
    id: 'toni-morrison', revision: 1, name: '托妮·莫里森', aliases: ['Toni Morrison'], categories: ['文艺', '历史'], gender: 'female',
    description: '作家、诺贝尔文学奖得主',
    birth: { localDate: '1931-02-18', precision: 'unknown', place: { label: '美国·俄亥俄州洛雷恩', countryCode: 'US', latitude: 41.4528, longitude: -82.1824 }, timeZone: 'America/New_York' },
    evidence: [{ fields: ['date', 'place', 'gender'], kind: 'reliable_date_only', title: 'Toni Morrison – Facts', publisher: 'Nobel Prize', url: 'https://www.nobelprize.org/prizes/literature/1993/morrison/facts/', citationNote: '诺贝尔奖资料支持 1931-02-18 生于美国俄亥俄州洛雷恩；未提供出生时刻。' }],
    editorial: { status: 'date-only', reviewedAt: REVIEWED_AT },
  },
  // 当地公历民用时与城市坐标取自资料页。偏移按出生当日核对，不能套用今天的夏令时规则。
  // https://data.iana.org/time-zones/tzdb/europe
  // https://data.iana.org/time-zones/tzdb/northamerica
  // https://data.iana.org/time-zones/tzdb/southamerica
  {
    id: 'werner-heisenberg', revision: 1, name: '维尔纳·海森堡', aliases: ['Werner Heisenberg', '海森堡'], categories: ['科技'], gender: 'male',
    description: '德国理论物理学家、诺贝尔物理学奖得主',
    birth: { localDate: '1901-12-05', localTime: '16:45', precision: 'minute', place: { label: '德国·维尔茨堡', countryCode: 'DE', latitude: 49.8, longitude: 9.9333 }, timeZone: 'Europe/Berlin', recordedUtcOffsetMinutes: 60 },
    evidence: [
      {
        fields: ['date', 'time', 'place', 'gender'], kind: 'official_record', title: 'Heisenberg, Werner', publisher: 'Astro-Databank',
        url: 'https://www.astro.com/astro-databank/Heisenberg%2C_Werner',
        citationNote: 'Rodden AA。来源注称 Steinbrecher 所持出生证与 Cassidy 传记《Beyond Uncertainty》第 11 页一致：维尔茨堡 16:45，中欧标准时（UTC+01:00）。',
      },
      {
        fields: ['date', 'place'], kind: 'reliable_date_only', title: 'Werner Heisenberg', publisher: 'University of St Andrews · MacTutor',
        url: 'https://mathshistory.st-andrews.ac.uk/Biographies/Heisenberg/',
        citationNote: '圣安德鲁斯大学传记记载 1901-12-05 生于维尔茨堡。',
      },
    ],
    editorial: { status: 'verified', reviewedAt: AA_REVIEWED_AT },
  },
  {
    id: 'ella-fitzgerald', revision: 1, name: '艾拉·菲茨杰拉德', aliases: ['Ella Fitzgerald', '埃拉·菲茨杰拉德'], categories: ['文艺'], gender: 'female',
    description: '美国爵士乐歌手',
    birth: { localDate: '1917-04-25', localTime: '12:30', precision: 'minute', place: { label: '美国·纽波特纽斯', countryCode: 'US', latitude: 36.9833, longitude: -76.4333 }, timeZone: 'America/New_York', recordedUtcOffsetMinutes: -300 },
    evidence: [
      {
        fields: ['date', 'time', 'place', 'gender'], kind: 'official_record', title: 'Fitzgerald, Ella', publisher: 'Astro-Databank',
        url: 'https://www.astro.com/astro-databank/Fitzgerald%2C_Ella',
        citationNote: 'Rodden AA。来源注称 Penelope Sitter 于 2017 年提供的出生证副本记载 12:30。纽波特纽斯当时为东部标准时（UTC-05:00）。',
      },
      {
        fields: ['date', 'place'], kind: 'reliable_date_only', title: 'Ella Fitzgerald · Biography', publisher: 'Ella Fitzgerald',
        url: 'https://www.ellafitzgerald.com/biography/',
        citationNote: '人物官网记载 1917-04-25 生于弗吉尼亚州纽波特纽斯。',
      },
    ],
    editorial: { status: 'verified', reviewedAt: AA_REVIEWED_AT },
  },
  {
    id: 'pier-paolo-pasolini', revision: 1, name: '皮埃尔·保罗·帕索里尼', aliases: ['Pier Paolo Pasolini', '帕索里尼'], categories: ['文艺'], gender: 'male',
    description: '意大利电影导演、作家',
    birth: { localDate: '1922-03-05', localTime: '06:30', precision: 'minute', place: { label: '意大利·博洛尼亚', countryCode: 'IT', latitude: 44.4833, longitude: 11.3333 }, timeZone: 'Europe/Rome', recordedUtcOffsetMinutes: 60 },
    evidence: [
      {
        fields: ['date', 'time', 'place', 'gender'], kind: 'official_record', title: 'Pasolini, Pier Paolo', publisher: 'Astro-Databank',
        url: 'https://www.astro.com/astro-databank/Pasolini%2C_Pier_Paolo',
        citationNote: 'Rodden AA。来源注列 Steinbrecher 提供的出生证及 Geslain 档案 p_q 第 34 页：博洛尼亚 06:30，中欧标准时（UTC+01:00）。',
      },
      {
        fields: ['date', 'place'], kind: 'reliable_date_only', title: 'Festival Pasolini', publisher: 'Comune di Bologna',
        url: 'https://cittadellamusica.comune.bologna.it/events/festival-pasolini',
        citationNote: '博洛尼亚市百年纪念活动资料记载 1922-03-05 生于当地。',
      },
    ],
    editorial: { status: 'verified', reviewedAt: AA_REVIEWED_AT },
  },
  {
    id: 'marilyn-monroe', revision: 1, name: '玛丽莲·梦露', aliases: ['Marilyn Monroe', '梦露'], categories: ['文艺'], gender: 'female',
    description: '美国电影演员',
    birth: { localDate: '1926-06-01', localTime: '09:30', precision: 'minute', place: { label: '美国·洛杉矶', countryCode: 'US', latitude: 34.05, longitude: -118.25 }, timeZone: 'America/Los_Angeles', recordedUtcOffsetMinutes: -480 },
    evidence: [
      {
        fields: ['date', 'time', 'place', 'gender'], kind: 'official_record', title: 'Monroe, Marilyn', publisher: 'Astro-Databank',
        url: 'https://www.astro.com/astro-databank/Monroe%2C_Marilyn',
        citationNote: 'Rodden AA。来源注列 Bob Garner 提供的出生证及《The Curious Death of Marilyn Monroe》所载证件照片。洛杉矶 09:30，太平洋标准时（UTC-08:00）。',
      },
      {
        fields: ['date', 'place'], kind: 'reliable_date_only', title: 'Marilyn Monroe', publisher: 'Biography.com',
        url: 'https://www.biography.com/actors/marilyn-monroe',
        citationNote: '传记记载 1926-06-01 生于洛杉矶，出生名为 Norma Jeane Mortenson。',
      },
    ],
    editorial: { status: 'verified', reviewedAt: AA_REVIEWED_AT },
  },
  {
    id: 'simone-veil', revision: 1, name: '西蒙娜·韦伊', aliases: ['Simone Veil', '西蒙娜·韦尔'], categories: ['历史'], gender: 'female',
    description: '法国律师、欧洲议会前议长',
    birth: { localDate: '1927-07-13', localTime: '08:15', precision: 'minute', place: { label: '法国·尼斯', countryCode: 'FR', latitude: 43.7, longitude: 7.25 }, timeZone: 'Europe/Paris', recordedUtcOffsetMinutes: 60 },
    evidence: [
      {
        fields: ['date', 'time', 'place', 'gender'], kind: 'official_record', title: 'Veil, Simone', publisher: 'Astro-Databank',
        url: 'https://www.astro.com/astro-databank/Veil%2C_Simone',
        citationNote: 'Rodden AA。来源注指向 Didier Geslain 档案 politique n-z 第 77 页的出生证。尼斯 08:15，当年法国夏令时为 UTC+01:00。',
      },
      {
        fields: ['date', 'place'], kind: 'reliable_date_only', title: 'Simone Veil · 1st parliamentary term', publisher: 'European Parliament',
        url: 'https://www.europarl.europa.eu/meps/en/1174/SIMONE_VEIL/history/1',
        citationNote: '欧洲议会履历记载 1927-07-13 生于尼斯，2017 年逝世。',
      },
    ],
    editorial: { status: 'verified', reviewedAt: AA_REVIEWED_AT },
  },
  {
    id: 'sally-ride', revision: 1, name: '萨莉·莱德', aliases: ['Sally Ride', '莎莉·莱德'], categories: ['科技', '历史'], gender: 'female',
    description: '美国宇航员、物理学家',
    birth: { localDate: '1951-05-26', localTime: '08:11', precision: 'minute', place: { label: '美国·洛杉矶', countryCode: 'US', latitude: 34.05, longitude: -118.25 }, timeZone: 'America/Los_Angeles', recordedUtcOffsetMinutes: -420 },
    evidence: [
      {
        fields: ['date', 'time', 'place', 'gender'], kind: 'official_record', title: 'Ride, Sally', publisher: 'Astro-Databank',
        url: 'https://www.astro.com/astro-databank/Ride%2C_Sally',
        citationNote: 'Rodden AA。来源注明 Rodden 持有出生证，资料页记洛杉矶 08:11，太平洋夏令时（UTC-07:00）。',
      },
      {
        fields: ['date', 'place'], kind: 'reliable_date_only', title: 'Sally K. Ride · Astronaut Biography', publisher: 'NASA',
        url: 'https://www.nasa.gov/wp-content/uploads/2015/05/ride_sally.pdf',
        citationNote: 'NASA 宇航员履历记载 1951-05-26 生于洛杉矶，2012 年逝世。',
      },
    ],
    editorial: { status: 'verified', reviewedAt: AA_REVIEWED_AT },
  },
  {
    id: 'ayrton-senna', revision: 1, name: '埃尔顿·塞纳', aliases: ['Ayrton Senna', '艾尔顿·塞纳', '塞纳'], categories: ['体育'], gender: 'male',
    description: '巴西一级方程式赛车手、三届世界冠军',
    birth: { localDate: '1960-03-21', localTime: '02:35', precision: 'minute', place: { label: '巴西·圣保罗', countryCode: 'BR', latitude: -23.5525, longitude: -46.6247 }, timeZone: 'America/Sao_Paulo', recordedUtcOffsetMinutes: -180 },
    evidence: [
      {
        fields: ['date', 'time', 'place', 'gender'], kind: 'official_record', title: 'Senna, Ayrton', publisher: 'Astro-Databank',
        url: 'https://www.astro.com/astro-databank/Senna%2C_Ayrton',
        citationNote: 'Rodden AA。Marcello Borges 转引塞纳逝世后报纸刊登的出生证，非原件亲验。圣保罗 02:35，当日为标准时（UTC-03:00）。',
      },
      {
        fields: ['date', 'place'], kind: 'reliable_date_only', title: 'Jornada Senna', publisher: 'Ayrton Senna',
        url: 'https://www.senna.com/jornada-senna/',
        citationNote: '塞纳官网生平资料记载 1960-03-21 生于圣保罗市。',
      },
    ],
    editorial: { status: 'verified', reviewedAt: AA_REVIEWED_AT },
  },
];

function parseDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error(`无效公历日期：${value}`);
  const parsed = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
  const date = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
  if (date.getUTCFullYear() !== parsed.year || date.getUTCMonth() + 1 !== parsed.month || date.getUTCDate() !== parsed.day) {
    throw new Error(`无效公历日期：${value}`);
  }
  return parsed;
}

function parseTime(value: string) {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new Error(`无效民用时间：${value}`);
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) throw new Error(`无效民用时间：${value}`);
  return { hour, minute };
}

function datePartsAtUtc(timestamp: number) {
  const date = new Date(timestamp);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate(), hour: date.getUTCHours(), minute: date.getUTCMinutes() };
}

function zoneOffsetMinutes(timeZone: string, instant: number) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(instant);
  const local = Object.fromEntries(parts.map(part => [part.type, Number(part.value)]));
  const localTimestamp = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute, local.second);
  return Math.round((localTimestamp - instant) / 60_000);
}

/** Resolve a local wall clock without consulting the host's default time zone. */
function localOffsetMinutes(timeZone: string, localTimestamp: number) {
  let offset = zoneOffsetMinutes(timeZone, localTimestamp);
  for (let i = 0; i < 2; i++) {
    const next = zoneOffsetMinutes(timeZone, localTimestamp - offset * 60_000);
    if (next === offset) return offset;
    offset = next;
  }
  throw new Error('该当地时刻在所选时区不存在');
}

function toZiweiHourIndex(hour: number, minute: number) {
  const totalMinutes = hour * 60 + minute;
  if (totalMinutes >= 1380) return 12;
  if (totalMinutes < 60) return 0;
  return Math.floor((totalMinutes - 60) / 120) + 1;
}

export function canonicalizeFamousReference(reference: FamousReference): CanonicalReferenceBirth {
  const sourceDate = parseDate(reference.birth.localDate);
  if (reference.birth.precision === 'unknown') {
    const noon = Date.UTC(sourceDate.year, sourceDate.month - 1, sourceDate.day, 12);
    const estimatedUtcOffsetMinutes = localOffsetMinutes(reference.birth.timeZone, noon);
    if (reference.birth.recordedUtcOffsetMinutes !== undefined
      && reference.birth.recordedUtcOffsetMinutes !== estimatedUtcOffsetMinutes) {
      throw new Error(`${reference.id} 时区偏移与当地日期不一致`);
    }
    return {
      referenceId: reference.id, referenceRevision: reference.revision, name: reference.name,
      gender: reference.gender, precision: reference.birth.precision, sourceLocal: sourceDate,
      unknownTime: true, estimatedUtcOffsetMinutes,
    };
  }
  if (!reference.birth.localTime) throw new Error(`${reference.id} 缺少出生时刻`);
  if (reference.birth.recordedUtcOffsetMinutes === undefined) throw new Error(`${reference.id} 缺少出生时区偏移`);
  const sourceTime = parseTime(reference.birth.localTime);
  const sourceTimestamp = Date.UTC(sourceDate.year, sourceDate.month - 1, sourceDate.day, sourceTime.hour, sourceTime.minute);
  const utcTimestamp = sourceTimestamp - reference.birth.recordedUtcOffsetMinutes * 60_000;
  if (!Number.isInteger(reference.birth.recordedUtcOffsetMinutes)
    || zoneOffsetMinutes(reference.birth.timeZone, utcTimestamp) !== reference.birth.recordedUtcOffsetMinutes) {
    throw new Error(`${reference.id} 时区偏移与当地记录时刻不一致`);
  }
  const beijingCivil = datePartsAtUtc(utcTimestamp + 480 * 60_000);
  const standardMeridian = reference.birth.recordedUtcOffsetMinutes / 4;
  const longitudeCorrectionMinutes = Math.round((reference.birth.place.longitude - standardMeridian) * 4);
  const localMeanSolar = datePartsAtUtc(sourceTimestamp + longitudeCorrectionMinutes * 60_000);
  return {
    referenceId: reference.id,
    referenceRevision: reference.revision,
    name: reference.name,
    gender: reference.gender,
    precision: reference.birth.precision,
    sourceLocal: { ...sourceDate, ...sourceTime },
    utcInstant: new Date(utcTimestamp).toISOString(),
    beijingCivil,
    localMeanSolar,
    ziweiHourIndex: toZiweiHourIndex(localMeanSolar.hour, localMeanSolar.minute),
    unknownTime: false,
  };
}

export function famousReferenceToBirthInfo(reference: FamousReference): BirthInfo {
  const canonical = canonicalizeFamousReference(reference);
  const base: BirthInfo = {
    year: canonical.sourceLocal.year,
    month: canonical.sourceLocal.month,
    day: canonical.sourceLocal.day,
    hour: canonical.ziweiHourIndex ?? 0,
    unknownTime: canonical.unknownTime,
    gender: reference.gender,
    name: reference.name,
    city: reference.birth.place.label,
    longitude: reference.birth.place.longitude,
    timeZone: reference.birth.timeZone,
    utcOffsetMinutes: canonical.estimatedUtcOffsetMinutes ?? reference.birth.recordedUtcOffsetMinutes,
    referenceId: reference.id,
    referenceRevision: reference.revision,
    sourceTimePrecision: reference.birth.precision,
  };
  if (canonical.unknownTime) return base;
  return {
    ...base,
    clockHour: canonical.sourceLocal.hour,
    clockMinute: canonical.sourceLocal.minute,
    localMeanSolarYear: canonical.localMeanSolar!.year,
    localMeanSolarMonth: canonical.localMeanSolar!.month,
    localMeanSolarDay: canonical.localMeanSolar!.day,
    localMeanSolarHour: canonical.localMeanSolar!.hour,
    localMeanSolarMinute: canonical.localMeanSolar!.minute,
    solarTermYear: canonical.beijingCivil!.year,
    solarTermMonth: canonical.beijingCivil!.month,
    solarTermDay: canonical.beijingCivil!.day,
    solarTermHour: canonical.beijingCivil!.hour,
    solarTermMinute: canonical.beijingCivil!.minute,
  };
}

export function getFamousReference(id: string, revision?: number) {
  return PUBLISHED_REFERENCES.find(item => item.id === id && (revision === undefined || item.revision === revision));
}

export function evidenceForField(reference: FamousReference, field: FamousReferenceEvidence['fields'][number]) {
  return reference.evidence.find(item => item.fields.includes(field)
    && item.kind !== 'internet_rumor' && item.kind !== 'rectification'
    && !(field === 'time' && item.kind === 'reliable_date_only')
    && item.title.trim() && item.publisher.trim() && item.citationNote.trim()
    && /^https:\/\/[^/\s]+/.test(item.url));
}

export function validateFamousReferences(references: FamousReference[] = FAMOUS_REFERENCES) {
  const errors: string[] = [];
  const keys = new Set<string>();
  for (const reference of references) {
    const key = `${reference.id}@${reference.revision}`;
    if (keys.has(key)) errors.push(`${key} 重复`);
    keys.add(key);
    if (reference.evidence.length === 0) errors.push(`${key} 缺少来源`);
    if (!reference.evidence.every(item => /^https:\/\//.test(item.url) && item.fields.length > 0)) errors.push(`${key} 来源字段不完整`);
    if (!Number.isFinite(reference.birth.place.latitude) || reference.birth.place.latitude < -90 || reference.birth.place.latitude > 90) errors.push(`${key} 纬度无效`);
    if (!Number.isFinite(reference.birth.place.longitude) || reference.birth.place.longitude < -180 || reference.birth.place.longitude > 180) errors.push(`${key} 经度无效`);
    const knownTime = reference.birth.precision !== 'unknown';
    if (!reference.birth.timeZone) errors.push(`${key} 时区无效`);
    if (!knownTime && reference.birth.localTime !== undefined) errors.push(`${key} 未知时辰不得写入代表时刻`);
    if (reference.editorial.status === 'verified' || reference.editorial.status === 'date-only') {
      if ((reference.editorial.status === 'verified') !== knownTime) errors.push(`${key} 审核状态与时刻精度不符`);
      for (const field of ['date', 'place', 'gender', 'time'] as const) {
        if (field === 'time' && !knownTime) continue;
        if (!evidenceForField(reference, field)) errors.push(`${key} 缺少可信字段来源：${field}`);
      }
    }
    try { canonicalizeFamousReference(reference); } catch (error) { errors.push(`${key} ${error instanceof Error ? error.message : '转换失败'}`); }
  }
  return errors;
}

export function isPublishableReference(reference: FamousReference) {
  return (reference.editorial.status === 'verified' || reference.editorial.status === 'date-only')
    && validateFamousReferences([reference]).length === 0;
}

export const PUBLISHED_REFERENCES = FAMOUS_REFERENCES.filter(isPublishableReference);
