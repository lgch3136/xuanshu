import type { BaziChart } from './types';
import { classicKey, classicQuery } from '../classics/query';

export interface BaziClassicEntry {
  source: string;
  topic: string;
  textType: '编校摘要';
  sourceUrl: string;
  principle: string;
  usage: string;
  boundary: string;
  appliesTo: string[];
}

export interface BaziClassicPassage {
  id: string;
  source: string;
  section: string;
  title: string;
  textType: '原文短摘' | '编校摘要';
  excerpt: string;
  sourceUrl: string;
  note: string;
  chartUse: string;
  boundary: string;
  topics: string[];
  keywords: string[];
  exampleFor?: { dayStem: string; monthBranch: string };
}

export interface BaziClassicSource {
  source: string;
  canonicalTitle: string;
  attributedAuthor: string;
  edition: string;
  sourceType: string;
  sourceUrl: string;
  accessStatus: string;
  localStatus: string;
  reliability: string;
  note: string;
}

const SOURCE_URLS = {
  ziping: 'https://ctext.org/wiki.pl?chapter=974137&if=gb&remap=gb',
  ditiansui: 'https://zh.wikisource.org/wiki/%E6%BB%B4%E5%A4%A9%E9%AB%93',
  sanming: 'https://zh.wikisource.org/wiki/%E4%B8%89%E5%91%BD%E9%80%9A%E6%9C%83_(%E5%9B%9B%E5%BA%AB%E5%85%A8%E6%9B%B8%E6%9C%AC)',
  sanmingVolume5: 'https://zh.wikisource.org/wiki/%E4%B8%89%E5%91%BD%E9%80%9A%E6%9C%83_(%E5%9B%9B%E5%BA%AB%E5%85%A8%E6%9B%B8%E6%9C%AC)/%E5%8D%B705',
  sanmingVolume10: 'https://zh.wikisource.org/wiki/%E4%B8%89%E5%91%BD%E9%80%9A%E6%9C%83_(%E5%9B%9B%E5%BA%AB%E5%85%A8%E6%9B%B8%E6%9C%AC)/%E5%8D%B710',
  yuanhai: 'https://ctext.org/wiki.pl?chapter=901791&if=gb&remap=gb',
  qiongtong: 'https://ctext.org/wiki.pl?if=gb&res=346166',
  qiongtongPassage: 'https://ctext.org/wiki.pl?chapter=208379&if=gb&remap=gb',
  shenfeng: 'https://ctext.org/wiki.pl?chapter=472359&if=gb&remap=gb',
  shenfengChange: 'https://ctext.org/wiki.pl?chapter=545846&if=gb&remap=gb',
  shenfengRemedy: 'https://ctext.org/wiki.pl?chapter=739505&if=gb&remap=gb',
  wuxing: 'https://ctext.org/wiki.pl?if=gb&remap=gb&res=190367',
  wuxingVolume32: 'https://ctext.org/wiki.pl?chapter=644037&if=gb&remap=gb',
  lixuzhong: 'https://ctext.org/wiki.pl?if=gb&remap=gb&res=537632',
  lixuzhongVolume3: 'https://ctext.org/wiki.pl?chapter=266636&if=gb&remap=gb',
} as const;

const BAZI_CLASSIC_SOURCES: BaziClassicSource[] = [
  {
    source: '子平真诠',
    canonicalTitle: '子平真诠评注',
    attributedAuthor: '沈孝瞻原论，徐乐吾评注本流传较广',
    edition: 'CTEXT《子平真诠评注》电子文本',
    sourceType: '中國哲學書電子化計劃',
    sourceUrl: SOURCE_URLS.ziping,
    accessStatus: '外部全文入口',
    localStatus: '原则索引、原文短摘与编校摘要',
    reliability: '评注本，需区分原论与评注',
    note: '用于月令、格局、用神成败与调候互参；引用时须区分沈氏原论、后人评注和本地摘要。',
  },
  {
    source: '滴天髓',
    canonicalTitle: '滴天髓',
    attributedAuthor: '刘伯温题署，任铁樵注本流传较广',
    edition: '维基文库公开文本入口',
    sourceType: 'Wikisource',
    sourceUrl: SOURCE_URLS.ditiansui,
    accessStatus: '外部全文入口',
    localStatus: '原则索引、原文短摘与编校摘要',
    reliability: '需版本比对',
    note: '用于五行气势、清浊与流通的原则提示；本地不扩写未收录原文。',
  },
  {
    source: '三命通会',
    canonicalTitle: '三命通会',
    attributedAuthor: '万民英',
    edition: '维基文库四库全书本入口',
    sourceType: 'Wikisource',
    sourceUrl: SOURCE_URLS.sanming,
    accessStatus: '外部全文入口',
    localStatus: '原则索引、原文短摘与编校摘要',
    reliability: '四库本，仍需逐条校勘',
    note: '用于十神名义、原局与岁运合参；四库提要本身也提示传本夹杂，页面只引用已登记篇目。',
  },
  {
    source: '渊海子平',
    canonicalTitle: '渊海子平',
    attributedAuthor: '徐大升编次，后世传本复杂',
    edition: 'CTEXT《渊海子平》电子文本',
    sourceType: '中國哲學書電子化計劃',
    sourceUrl: SOURCE_URLS.yuanhai,
    accessStatus: '外部全文入口',
    localStatus: '原则索引、原文短摘与编校摘要',
    reliability: '传本复杂，需版本比对',
    note: '用于十神、六亲和日主中心法的摘要入口；不把单一十神名词直接当结论。',
  },
  {
    source: '穷通宝鉴',
    canonicalTitle: '穷通宝鉴',
    attributedAuthor: '余春台辑，成书与传本信息仍待版本研究',
    edition: 'CTEXT《穷通宝鉴》电子文本',
    sourceType: '中國哲學書電子化計劃',
    sourceUrl: SOURCE_URLS.qiongtong,
    accessStatus: '外部全文入口',
    localStatus: '原则索引、原文短摘与编校摘要',
    reliability: '底本未标，需逐条校勘',
    note: '用于按日主、月份观察寒暖燥湿；电子文本未标底本，不能把单条月令口诀扩成普遍结论。',
  },
  {
    source: '神峰通考',
    canonicalTitle: '神峰通考',
    attributedAuthor: '明代张楠',
    edition: 'CTEXT《神峰通考》电子文本',
    sourceType: '中國哲學書電子化計劃',
    sourceUrl: SOURCE_URLS.shenfeng,
    accessStatus: '外部全文入口',
    localStatus: '原则索引、原文短摘与编校摘要',
    reliability: '电子文本，需与影印本比对',
    note: '用于日主、月令、旺衰轻重和病药思路；保留其强调变通的部分，不照搬宿命化断语。',
  },
  {
    source: '五行精纪',
    canonicalTitle: '五行精纪',
    attributedAuthor: '宋代廖中',
    edition: 'CTEXT《五行精纪》电子文本',
    sourceType: '中國哲學書電子化計劃',
    sourceUrl: SOURCE_URLS.wuxing,
    accessStatus: '外部全文入口',
    localStatus: '原则索引、原文短摘与编校摘要',
    reliability: '底本未标，需逐条校勘',
    note: '用于补充三命法源流、五行衰旺与刑害材料；神煞只作从属线索，不置于五行结构之前。',
  },
  {
    source: '李虚中命书',
    canonicalTitle: '李虚中命书',
    attributedAuthor: '旧题鬼谷子撰、唐李虚中注，后世有所增益',
    edition: 'CTEXT《钦定四库全书》本 OCR 对照',
    sourceType: '中國哲學書電子化計劃',
    sourceUrl: SOURCE_URLS.lixuzhong,
    accessStatus: '外部图文入口',
    localStatus: '源流索引、原文短摘与编校摘要',
    reliability: '四库本 OCR，需核对图文',
    note: '用于说明早期三命法与五行四时背景；其年、月、日法和后世四柱子平法不可直接混为一体。',
  },
];

const BAZI_CLASSIC_PRINCIPLES: Array<Omit<BaziClassicEntry, 'textType' | 'sourceUrl'>> = [
  {
    source: '子平真诠',
    topic: '月令与格局',
    principle: '先以月令为提纲，观察日主得令与否，再看财官印食能否成格成用。',
    usage: '用于确定读盘顺序：先看月令和格局，再看十神配置。',
    boundary: '不能只凭某一个十神就直接判断事业、财运或关系结果。',
    appliesTo: ['overview', 'career', 'wealth', 'temperament'],
  },
  {
    source: '滴天髓',
    topic: '五行气势',
    principle: '重在五行气势、清浊、顺逆与流通，不宜只抓单柱或单神下断语。',
    usage: '用于判断五行是否流通、是否偏枯，以及盘面需要怎样的调和方向。',
    boundary: '不能把“五行缺某项”简化成机械补色、补物或单一行为。',
    appliesTo: ['overview', 'temperament', 'timing'],
  },
  {
    source: '三命通会',
    topic: '岁运会通',
    principle: '把四柱、十神、格局、神煞与大运流年合参，判断何处被岁运触发。',
    usage: '用于把原局、大运、流年放在同一张时间线上合参。',
    boundary: '不能把某一年说成唯一结局，只能提示哪些主题更容易被触发。',
    appliesTo: ['overview', 'career', 'wealth', 'relationship', 'timing'],
  },
  {
    source: '渊海子平',
    topic: '十神六亲',
    principle: '以日主为中心安十神，财官印食比劫各有其象，需结合旺衰与位置看。',
    usage: '用于解释十神象意和它在年、月、日、时不同位置的侧重。',
    boundary: '不能脱离日主强弱、藏干和岁运，只按一个十神名称下结论。',
    appliesTo: ['overview', 'career', 'wealth', 'relationship'],
  },
  {
    source: '穷通宝鉴',
    topic: '调候取用',
    principle: '四时寒暖燥湿不同，同一日主在不同月令下取用有别，重视调候。',
    usage: '用于给日主和月令加入季节环境，辅助判断寒暖燥湿。',
    boundary: '不能把调候等同于现实生活中的医疗、药物或投资建议。',
    appliesTo: ['overview', 'temperament', 'timing'],
  },
  {
    source: '神峰通考',
    topic: '旺衰与病药',
    principle: '先从日主、月令和全局轻重找出结构不畅之处，再观察是否有字能够疏通或制化，并随岁运变通。',
    usage: '用于补充旺衰、承载与病药思路，帮助说明同一十神为何在不同结构中表现不同。',
    boundary: '病药只是传统结构比喻，不是疾病诊断，也不能据此给出治疗或用药建议。',
    appliesTo: ['overview', 'career', 'wealth', 'temperament', 'timing'],
  },
  {
    source: '五行精纪',
    topic: '五行为先',
    principle: '先辨五行衰旺、生克和四时气势，再把禄马、刑害等神煞放在从属位置参看。',
    usage: '用于约束阅读顺序，避免页面上的神煞或单一关系词盖过四柱主体结构。',
    boundary: '不能把神煞名称直接翻译成现实事件，更不能据此制造恐吓式结论。',
    appliesTo: ['overview', 'timing', 'relationship'],
  },
  {
    source: '李虚中命书',
    topic: '五行四时源流',
    principle: '以出生时的五行、四时与衰旺为观察基础，是后世三命法的重要历史线索之一。',
    usage: '用于交代五行四时与衰旺语言的源流，并辅助理解季节环境为何重要。',
    boundary: '早期三命法与后世四柱子平法体例不同，不能直接用旧法条目替代当前四柱算法。',
    appliesTo: ['overview', 'temperament', 'timing'],
  },
];

const BAZI_CLASSICS: BaziClassicEntry[] = BAZI_CLASSIC_PRINCIPLES.map(entry => ({
  ...entry,
  textType: '编校摘要',
  sourceUrl: BAZI_CLASSIC_SOURCES.find(source => source.source === entry.source)?.sourceUrl ?? '',
}));

const BAZI_CLASSIC_PASSAGES: BaziClassicPassage[] = [
  {
    id: 'ziping-month-command',
    source: '子平真诠',
    section: '论用神',
    title: '月令为读盘入口',
    textType: '编校摘要',
    excerpt: '先以月令作为读盘入口，再把四柱干支归入同一结构观察。',
    sourceUrl: SOURCE_URLS.ziping,
    note: '子平体系常先看月令，因为月令代表出生时节的气候和旺衰环境。',
    chartUse: '用于判断日主是否得令，再看财官印食是否能成路。',
    boundary: '月令是入口，不是唯一结论；仍需合看天干透出、地支藏干和岁运。',
    topics: ['overview', 'career', 'wealth', 'temperament'],
    keywords: ['月令', '提纲', '格局', '用神', '日主', '旺衰'],
  },
  {
    id: 'ziping-wealth-officer',
    source: '子平真诠',
    section: '论财官',
    title: '财官要看承载',
    textType: '编校摘要',
    excerpt: '财官印食各有取用，关键在全局是否能够承载与配合。',
    sourceUrl: SOURCE_URLS.ziping,
    note: '财官并非越多越好，关键是日主能否承载，以及印食是否能形成顺畅路径。',
    chartUse: '用于事业、职责、资源配置的结构判断。',
    boundary: '不能把财星直接等同现实财富，也不能把官杀直接等同职位升降。',
    topics: ['career', 'wealth', 'overview'],
    keywords: ['财', '官', '印', '食', '事业', '资源', '正财', '偏财', '正官', '七杀'],
  },
  {
    id: 'ditiansui-flow',
    source: '滴天髓',
    section: '形气',
    title: '看气势与流通',
    textType: '编校摘要',
    excerpt: '五行不只计数量，还要看气势能否流通，以及偏枯处有无调和路径。',
    sourceUrl: SOURCE_URLS.ditiansui,
    note: '五行判断重在气势能否流通，偏枯处要看是否有调和路径。',
    chartUse: '用于解释五行偏显、偏弱，以及为什么不能只看“缺什么”。',
    boundary: '不把五行补偏简化为颜色、饰物、方位或单一行为建议。',
    topics: ['overview', 'temperament', 'timing'],
    keywords: ['五行', '气势', '流通', '偏枯', '补偏', '木', '火', '土', '金', '水'],
  },
  {
    id: 'ditiansui-clear-mixed',
    source: '滴天髓',
    section: '清浊',
    title: '清浊不只看强弱',
    textType: '编校摘要',
    excerpt: '清浊、根气和相互牵制要合看，不能把十神名称直接套成结果。',
    sourceUrl: SOURCE_URLS.ditiansui,
    note: '同样的十神在不同结构里意义不同，需要看根气、位置和相互牵制。',
    chartUse: '用于提醒解读不要只按十神名词套模板。',
    boundary: '不能把“清浊”做成品格高低评判，只用于结构复杂度观察。',
    topics: ['overview', 'career', 'wealth'],
    keywords: ['清浊', '十神', '根气', '财', '官', '格局'],
  },
  {
    id: 'sanming-timing',
    source: '三命通会',
    section: '论大运',
    title: '原局与岁运会通',
    textType: '编校摘要',
    excerpt: '以四柱为底盘，把大运与流年作为后续触发条件合参。',
    sourceUrl: SOURCE_URLS.sanming,
    note: '原局像底盘，大运流年像触发条件，二者要合参。',
    chartUse: '用于解释为什么页面同时显示当前大运、近年流年和岁运快读。',
    boundary: '岁运只能提示主题被触发，不把某一年断成唯一结果。',
    topics: ['timing', 'career', 'wealth', 'relationship'],
    keywords: ['大运', '流年', '岁运', '触发', '四柱', '乙酉', '丙午'],
  },
  {
    id: 'sanming-combine',
    source: '三命通会',
    section: '论合冲刑害',
    title: '合冲刑害要回到主题',
    textType: '编校摘要',
    excerpt: '合冲刑害只说明结构互动，仍须回到位置、轻重和现实主题。',
    sourceUrl: SOURCE_URLS.sanming,
    note: '地支关系只说明结构互动，仍要回到喜忌、位置和现实主题。',
    chartUse: '用于提醒关系、职业和流年解读不要只抓一个合冲词。',
    boundary: '不因冲合就做婚恋去留、搬迁、投资等重大决策建议。',
    topics: ['timing', 'relationship', 'overview'],
    keywords: ['合', '冲', '刑', '害', '喜忌', '关系', '流年'],
  },
  {
    id: 'yuanhai-ten-gods',
    source: '渊海子平',
    section: '论十神',
    title: '十神以日主为中心',
    textType: '编校摘要',
    excerpt: '十神是以日主为中心的关系语言，需结合位置、旺衰与藏干。',
    sourceUrl: SOURCE_URLS.yuanhai,
    note: '十神是以日主为中心的关系语言，需结合位置、旺衰和藏干。',
    chartUse: '用于解释正财、偏财、正官、七杀、印食比劫等象意。',
    boundary: '不能脱离日主强弱和岁运，只按一个十神名词下判断。',
    topics: ['overview', 'career', 'wealth', 'relationship'],
    keywords: ['十神', '日主', '财', '官', '印', '食神', '伤官', '比劫'],
  },
  {
    id: 'qiongtong-season',
    source: '穷通宝鉴',
    section: '五行四时',
    title: '调候先看季节',
    textType: '编校摘要',
    excerpt: '同一日主落在不同月份，应先辨寒暖燥湿，再讨论调候与取用。',
    sourceUrl: SOURCE_URLS.qiongtong,
    note: '同一日主在不同月令中，需要先看季节环境，再谈取用。',
    chartUse: '用于解释季节环境和五行观察为什么与出生月份有关。',
    boundary: '调候不是医疗、药物或养生处方，只能作为节律观察。',
    topics: ['overview', 'temperament', 'timing'],
    keywords: ['调候', '季节', '寒暖', '燥湿', '月令', '取用'],
  },
  {
    id: 'ziping-yongshen-original',
    source: '子平真诠',
    section: '八·论用神',
    title: '用神先从月令求',
    textType: '原文短摘',
    excerpt: '八字用神，专求月令，以日干配月令地支，而生克不同，格局分焉。',
    sourceUrl: SOURCE_URLS.ziping,
    note: '这条原文说明月令与日干的生克关系是格局分析的起点，后文仍要求四柱逐干逐支参配。',
    chartUse: '用于校正读盘顺序，先看月令，再看透干、藏干与四柱配合。',
    boundary: '据《子平真诠评注》入口，原论与评注须分辨。“用神”属于该书格局体系，不能与简化的五行补偏值画等号。',
    topics: ['overview', 'career', 'wealth', 'temperament'],
    keywords: ['月令', '用神', '日干', '日主', '格局', '生克'],
  },
  {
    id: 'ziping-climate-original',
    source: '子平真诠',
    section: '十四·论用神配气候得失',
    title: '月令仍须与气候互参',
    textType: '原文短摘',
    excerpt: '论命惟以月令用神为主，然亦须配气候而互参之。',
    sourceUrl: SOURCE_URLS.ziping,
    note: '原文把格局用神与气候并列互参，说明月令中心并不等于忽略寒暖环境。',
    chartUse: '用于把月令、五行气势和寒暖燥湿放在同一层观察。',
    boundary: '据《子平真诠评注》入口，原论与评注须分辨。气候是传统命理结构语言，不对应现实中的医学诊断或处方。',
    topics: ['overview', 'temperament', 'timing'],
    keywords: ['月令', '用神', '气候', '调候', '寒暖', '燥湿'],
  },
  {
    id: 'ditiansui-pattern-original',
    source: '滴天髓',
    section: '格局论',
    title: '十神与格局同看',
    textType: '原文短摘',
    excerpt: '财官印绶分偏正，兼论食伤格局定。',
    sourceUrl: 'https://zh.wikisource.org/zh-hans/%E6%BB%B4%E5%A4%A9%E9%AB%93/06',
    note: '这一句将财、官、印、食伤放回格局中讨论，不支持按单个十神孤立下断语。',
    chartUse: '用于解释页面为何同时显示天干十神、地支主气和藏干十神。',
    boundary: '不能因出现某个十神，就直接推出财富、职位、关系或健康结果。',
    topics: ['overview', 'career', 'wealth', 'relationship'],
    keywords: ['财', '官', '印绶', '食神', '伤官', '十神', '格局'],
  },
  {
    id: 'sanming-ten-gods-original',
    source: '三命通会',
    section: '卷五·论古人立印食官财名义',
    title: '印食官财为纲',
    textType: '原文短摘',
    excerpt: '徐子平论格局，独以印食官财四者为纲。',
    sourceUrl: SOURCE_URLS.sanmingVolume5,
    note: '卷五随后从日干生克说明印、食、官、财等名称的关系来源。',
    chartUse: '用于理解十神是围绕日主建立的生克关系，不是固定人格标签。',
    boundary: '原文中的社会比附带有时代背景，页面只取其关系结构，不照搬身份判断。',
    topics: ['overview', 'career', 'wealth', 'relationship'],
    keywords: ['印', '食', '官', '财', '日干', '十神', '生克'],
  },
  {
    id: 'sanming-timing-original',
    source: '三命通会',
    section: '卷十·看命口诀',
    title: '流运与行年并察',
    textType: '原文短摘',
    excerpt: '当详流运之源，要察行年之位。',
    sourceUrl: SOURCE_URLS.sanmingVolume10,
    note: '短句强调运程与具体行年要合看，不能只拿某一流年干支孤立判断。',
    chartUse: '用于联动大运、流年与流月辅助柱，并观察原局关系何时被触发。',
    boundary: '只可提示结构和时间主题，不可据此断定某年必然发生具体事件。',
    topics: ['timing', 'career', 'wealth', 'relationship'],
    keywords: ['大运', '流运', '流年', '行年', '岁运', '时间'],
  },
  {
    id: 'yuanhai-order-original',
    source: '渊海子平',
    section: '四言独步',
    title: '先月令，后日主财官',
    textType: '原文短摘',
    excerpt: '先观月令，论格推详；以日为主，专论财官。',
    sourceUrl: SOURCE_URLS.yuanhai,
    note: '原文把月令、格局、日主与财官排成连续的阅读顺序。',
    chartUse: '用于说明月令提供时节背景，十神则围绕日主建立关系。',
    boundary: '“财官”是传统关系术语，不能直接等同存款数额或现实职级。',
    topics: ['overview', 'career', 'wealth'],
    keywords: ['月令', '日主', '财官', '格局', '四柱'],
  },
  {
    id: 'qiongtong-winter-jia-original',
    source: '穷通宝鉴',
    section: '甲木·十二月',
    title: '调候需细分日主与月份',
    textType: '原文短摘',
    excerpt: '十二月甲木，天寒气冻，木性极寒，无生发之象。',
    sourceUrl: SOURCE_URLS.qiongtongPassage,
    note: '这是一条专论甲木生于十二月的例句，显示该书按日主与月份细分调候。',
    chartUse: '用于甲木与对应月令语境中的调候示例，不移植到其他日主。',
    boundary: '这是具体月令条目，不是所有冬生八字的统一结论，也不是身体健康判断。',
    topics: ['overview', 'temperament', 'timing'],
    keywords: ['甲木', '十二月', '冬', '天寒', '调候', '月令'],
    exampleFor: { dayStem: '甲', monthBranch: '丑' },
  },
  {
    id: 'shenfeng-change-original',
    source: '神峰通考',
    section: '万金赋',
    title: '旺衰判断贵在变通',
    textType: '原文短摘',
    excerpt: '消息妙在变通，祸福当察衰旺。',
    sourceUrl: SOURCE_URLS.shenfengChange,
    note: '原文把“变通”和“察衰旺”放在一起，适合用来约束机械套诀。',
    chartUse: '用于提醒旺衰要结合全局与岁运变化，不以单一比例定性。',
    boundary: '页面的五行百分比只是分布观察，不能据此直接宣称身强、身弱或祸福。',
    topics: ['overview', 'timing', 'temperament'],
    keywords: ['变通', '旺衰', '大运', '流年', '五行'],
  },
  {
    id: 'shenfeng-remedy-original',
    source: '神峰通考',
    section: '病药说类',
    title: '先辨结构之病',
    textType: '原文短摘',
    excerpt: '何以为之病？原八字中原所害之神也。',
    sourceUrl: SOURCE_URLS.shenfengRemedy,
    note: '该篇把妨碍全局流通的关键处比作“病”，再讨论能否有字去除或疏通。',
    chartUse: '用于寻找结构中最需要处理的矛盾，再看制化是否真实存在。',
    boundary: '“病药”只是传统结构比喻，不指向身体疾病，也不能据此提供医疗建议。',
    topics: ['overview', 'career', 'wealth', 'timing'],
    keywords: ['病药', '病', '药', '制化', '旺衰', '流通'],
  },
  {
    id: 'shenfeng-method-original',
    source: '神峰通考',
    section: '看命入式',
    title: '排盘以日主为中心',
    textType: '原文短摘',
    excerpt: '凡看命，排下八字，以日为主。',
    sourceUrl: SOURCE_URLS.shenfeng,
    note: '后文继续按年、月、日、时说明观察层次，并强调得令与身旺的配合。',
    chartUse: '用于统一四柱、辅助柱与十神的参照中心，避免列与列之间失去主线。',
    boundary: '年、月、日、时的古代六亲比附只作历史材料，不作为现实关系结论。',
    topics: ['overview', 'career', 'wealth', 'relationship'],
    keywords: ['日主', '八字', '四柱', '月令', '得令', '旺衰'],
  },
  {
    id: 'wuxing-priority-original',
    source: '五行精纪',
    section: '第三十二卷',
    title: '五行为先，神煞从论',
    textType: '原文短摘',
    excerpt: '故知命以五行为先，神杀则从而论之矣。',
    sourceUrl: SOURCE_URLS.wuxingVolume32,
    note: '这一句明确了五行主体与神煞辅助的先后层级。',
    chartUse: '用于控制页面信息优先级，先看日主、月令、五行与十神，再看神煞和刑害线索。',
    boundary: '神煞只能作为补充，不可单独制造吉凶事件或恐吓式判断。',
    topics: ['overview', 'timing', 'relationship'],
    keywords: ['五行', '神煞', '神杀', '刑害', '旺衰', '优先级'],
  },
  {
    id: 'lixuzhong-season-original',
    source: '李虚中命书',
    section: '卷下',
    title: '五行与四时为性命背景',
    textType: '原文短摘',
    excerpt: '人之生也，禀五行四时之气为性命。',
    sourceUrl: SOURCE_URLS.lixuzhongVolume3,
    note: '这条材料提供早期三命法重视五行与四时的历史背景。',
    chartUse: '用于说明季节气候为何会进入后世子平法的结构观察。',
    boundary: '该书成书与增益层次复杂，且早期三命法不等同当前四柱体系，只作源流参照。',
    topics: ['overview', 'temperament', 'timing'],
    keywords: ['五行', '四时', '气', '性命', '源流', '季节'],
  },
];

function detectBaziTopic(prompt: string) {
  if (/事业|工作|职业|官|升职|创业/.test(prompt)) return 'career';
  if (/财|钱|收入|投资|理财/.test(prompt)) return 'wealth';
  if (/感情|婚|恋|伴侣|桃花/.test(prompt)) return 'relationship';
  if (/流年|大运|今年|明年|时间|运势/.test(prompt)) return 'timing';
  if (/性格|脾气|人格|天赋|优势/.test(prompt)) return 'temperament';
  return 'overview';
}

export function getBaziClassicEntries(prompt: string, chart?: BaziChart): BaziClassicEntry[] {
  const { books } = classicQuery(prompt, SOURCE_TITLES);
  if (books.size) return BAZI_CLASSICS.filter(entry => matchesSource(books, entry.source));
  const topic = detectBaziTopic(prompt);
  const useful = new Set(chart?.usefulElements ?? []);
  const hits = BAZI_CLASSICS.filter(entry => entry.appliesTo.includes(topic));
  const baseline = BAZI_CLASSICS.filter(entry => ['子平真诠', '三命通会'].includes(entry.source));
  const merged = [...baseline, ...hits, ...(
    useful.size > 0 ? BAZI_CLASSICS.filter(entry => entry.source === '穷通宝鉴') : []
  )];
  return Array.from(new Map(merged.map(entry => [entry.source, entry])).values()).slice(0, 4);
}

export function getAllBaziClassicEntries(): BaziClassicEntry[] {
  return BAZI_CLASSICS;
}

export function getAllBaziClassicPassages(): BaziClassicPassage[] {
  return BAZI_CLASSIC_PASSAGES;
}

export function getAllBaziClassicSources(): BaziClassicSource[] {
  return BAZI_CLASSIC_SOURCES;
}

export function getBaziClassicSource(source: string): BaziClassicSource | undefined {
  return BAZI_CLASSIC_SOURCES.find(item => item.source === source);
}

const SOURCE_TITLES = BAZI_CLASSIC_SOURCES.flatMap(item => [item.source, item.canonicalTitle]);

function matchesSource(books: Set<string>, source: string) {
  return !books.size || books.has(source) || books.has(getBaziClassicSource(source)?.canonicalTitle ?? '');
}

function chartKeywords(chart?: BaziChart) {
  if (!chart || chart.birthInfo.unknownTime) return new Set<string>();
  const precision = chart.birthInfo.sourceTimePrecision;
  return new Set(chart.pillars
    .filter(p => !p.isApproximate && (p.key !== 'time' || !precision || precision === 'minute'))
    .flatMap(p => chart.pillars[2].isApproximate ? [p.ganZhi] : [p.ganZhi, p.tenGodStem, ...p.tenGodBranches]));
}

function rankPassages(query: string, limit: number, chart?: BaziChart) {
  const { terms, books, text } = classicQuery(query, SOURCE_TITLES);
  if ((!terms.length && !books.size) || limit <= 0) return [];
  const context = chartKeywords(chart);
  const topic = detectBaziTopic(text);
  const ranked = BAZI_CLASSIC_PASSAGES.flatMap(passage => {
    if (!matchesSource(books, passage.source)) return [];
    const primary = [passage.title, passage.section, passage.excerpt].map(classicKey);
    const exact = primary.includes(text) || passage.id === text;
    const example = passage.exampleFor;
    if (chart && example && !exact && !books.size && !/甲木|十二月/.test(text)
      && (chart.birthInfo.unknownTime || chart.pillars[2].isApproximate || chart.pillars[1].isApproximate
        || chart.dayMaster.stem !== example.dayStem
        || chart.pillars[1].branch !== example.monthBranch)) return [];

    const supporting = [passage.note, passage.chartUse, passage.boundary, ...passage.keywords].map(classicKey);
    const score = terms.reduce((sum, term) => {
      if (primary.some(field => field.includes(term))) return sum + 4;
      if (supporting.some(field => field.includes(term))) return sum + 2;
      if (chart && passage.keywords.some(key => key.length > 1 && term.includes(key))) return sum + 1;
      return sum;
    }, 0);
    // Chart keywords and topic tags can break ties, never manufacture a search hit.
    if (!exact && !score && terms.length) return [];
    const related = passage.keywords.filter(keyword => context.has(keyword)).length;
    const onTopic = passage.topics.includes(topic);
    return [{ passage, exact, score, related, onTopic }];
  });
  return ranked.sort((a, b) => Number(b.exact) - Number(a.exact)
    || b.score - a.score || Number(b.onTopic) - Number(a.onTopic) || b.related - a.related
    || a.passage.id.localeCompare(b.passage.id))
    .slice(0, limit).map(item => item.passage);
}

export function searchBaziClassicPassages(query: string, chart?: BaziChart, limit = 5): BaziClassicPassage[] {
  return rankPassages(query, limit, chart);
}

export function searchBaziClassicLibrary(query: string, limit = 50): BaziClassicPassage[] {
  return rankPassages(query, limit);
}
