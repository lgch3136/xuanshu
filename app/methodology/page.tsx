import Link from 'next/link';

export const metadata = {
  title: '专业口径与计算边界 · 玄枢',
  description: '公开玄枢紫微斗数与子平八字采用的计算版本、历法规则、已计算项目、未计算项目和资料来源。',
};

const sources = [
  ['iztro 官方仓库', 'https://github.com/SylarLong/iztro'],
  ['iztro 运限文档', 'https://docs.iztro.com/posts/horoscope'],
  ['iztro 古籍校录', 'https://docs.iztro.com/learn/ancientBook'],
  ['lunar-javascript 官方仓库', 'https://github.com/6tail/lunar-javascript'],
  ['6tail 八字干支文档', 'https://6tail.cn/calendar/lunar.ganzhi.html'],
  ['中国哲学书电子化计划', 'https://ctext.org/'],
] as const;

function StatusSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section style={{ padding: '26px 0', borderTop: '1px solid rgba(47,113,136,0.18)' }}>
      <h2 style={{ margin: '0 0 14px', color: 'var(--tx-0)', fontSize: '21px' }}>{title}</h2>
      <div className="space-y-3" style={{ color: 'var(--tx-1)', fontSize: '15px', lineHeight: 1.85 }}>{children}</div>
    </section>
  );
}

function MethodPoint({ label, children }: { label: string; children: React.ReactNode }) {
  return <p><strong style={{ color: 'var(--tx-0)' }}>{label}：</strong>{children}</p>;
}

export default function MethodologyPage() {
  return (
    <main className="mystic-page" style={{ minHeight: '100vh' }}>
      <header className="px-6 py-4 flex items-center justify-between" style={{ borderBottom: '1px solid rgba(47,113,136,0.18)', background: 'color-mix(in srgb, var(--bg-page) 86%, transparent)', backdropFilter: 'blur(18px)' }}>
        <Link href="/" style={{ color: 'var(--ac)', fontSize: '12px', textDecoration: 'none' }}>← 首页</Link>
        <span style={{ color: 'var(--tx-3)', fontSize: '12px', letterSpacing: '0.16em' }}>方法与边界</span>
        <Link href="/library" style={{ color: 'var(--ac)', fontSize: '12px', textDecoration: 'none' }}>资料库 →</Link>
      </header>

      <div className="max-w-3xl mx-auto px-5 sm:px-6 py-8 sm:py-12">
        <div style={{ marginBottom: '28px' }}>
          <h1 className="text-2xl sm:text-4xl" style={{ marginBottom: '14px', color: 'var(--tx-0)' }}>专业口径与计算边界</h1>
          <p style={{ color: 'var(--tx-1)', fontSize: '16px', lineHeight: 1.85 }}>
            同一时刻，两张盘的流年可能不同。以北京时间 2024 年 2 月 4 日 17:00 为例，立春已过，八字流年为甲辰；紫微流年仍是癸卯，到 2 月 10 日正月初一才换为甲辰。
          </p>
        </div>

        <StatusSection title="出生时间与观察时间">
          <MethodPoint label="出生记录">普通排盘按北京时间录入。命例若记有出生时的 UTC 偏移，按当地民用时间和该偏移换算，不自动推定历史时区或夏令时。</MethodPoint>
          <MethodPoint label="经度校正">相对时区标准经线，向东每度加 4 分钟，向西每度减 4 分钟，取整到分钟。所得为地方平太阳时，未计均时差，不等同于真太阳时。未填经度时沿用录入的民用时间。</MethodPoint>
          <MethodPoint label="观察时刻">两套盘都按北京时间看岁运，不再套用出生地经度。八字按所填分钟的第 0 秒排盘；若恰逢交节，需核对交节秒数。</MethodPoint>
        </StatusSection>

        <StatusSection title="紫微斗数">
          <MethodPoint label="本命">采用 iztro 2.5.8 默认三合配置，排命宫、身宫、五行局、十二宫星曜与庙旺、四套十二神及生年四化。闰月初一至十五按本月，十六日起按次月安星。晚子时不重复换日，保留原始生日。</MethodPoint>
          <MethodPoint label="换年与大限">正月初一换年、增虚岁，大限从起限虚岁对应的正月初一开始。只选年份时以当年 7 月 1 日定位；指定日期合参时，按该日所在的农历年排流年。</MethodPoint>
          <MethodPoint label="晚子时">北京时间 23:00 至 23:59，流日、流时的宫位和四化按次日早子时排。流年、流月、虚岁仍按当日农历日期，零点才进入次日。</MethodPoint>
          <MethodPoint label="合参">可分看或合参大限、流年、流月、流日、流时的宫位和四化。各层保留来源，只有大限和流年另列动态曜。主盘不单列小限、宫干自化或来因宫。</MethodPoint>
          <MethodPoint label="时辰不详">以早子时占位，命身宫与运限只作暂排，不列格局索引。确定时辰后需重新排盘。</MethodPoint>
        </StatusSection>

        <StatusSection title="子平八字">
          <MethodPoint label="年柱与月柱">采用 lunar-javascript 1.7.7。将出生瞬间换算为北京时间，立春交节时换年，立春、惊蛰等十二节交节时换月，不以农历初一为月界。</MethodPoint>
          <MethodPoint label="日柱与时柱">采用 EightChar 的 23:00 换日规则（sect 1）。出生有经度时用地方平太阳时，流日、流时用北京时间。十神以本命日干为准，另列藏干、十二长生、纳音与旬空。</MethodPoint>
          <MethodPoint label="起运与交运">按年干阴阳与性别定顺逆，阳男阴女顺行，阴男阳女逆行。顺数至下一节，逆数至上一节，按时辰折算起运。当前大运以交运日期为界，不在交运年的元旦提前切换。</MethodPoint>
          <MethodPoint label="流年与流月">流年列表按各年同月日、同时刻比较，闰日遇平年取 2 月 28 日。虚岁按农历年差加一。十二流月从寅月起，选月时以公历 15 日定位，不代表当日换月。</MethodPoint>
          <MethodPoint label="时辰不详">以出生地正午暂排，时柱不参与五行占比或合冲统计。只知时辰时，显示的钟点也是暂估值。可能跨日时，日主与十神需复核；跨节时不定交运日，跨立春时顺逆也待确认。</MethodPoint>
        </StatusSection>

        <StatusSection title="五行占比与旺衰">
          <MethodPoint label="占比怎么算">每个天干计 1.2，地支计 1，藏干按本气、中气、余气另加权。时辰不详只计年、月、日三柱。各项百分比分别取整，合计可能不等于 100%。</MethodPoint>
          <MethodPoint label="如何看旺衰">日主同五行占比高，不能单凭这点断身强；占比低也不等于喜用。月令、同气藏干和透干另列供核对，不据此自动判定完整旺衰、格局成败、调候用神、喜忌或合化成立。</MethodPoint>
          <MethodPoint label="岁运主题线">按十神、五行和合冲刑害破等关系比较各年主题的相对显著程度。曲线高低不代表吉凶、财富、健康或事件概率。</MethodPoint>
        </StatusSection>

        <StatusSection title="资料身份">
          <p>只有标为“原文短摘”的条目可以按短摘引用；“编校摘要”是玄枢的现代整理，不是古籍原句，也不冒充特定老师原话。传本复杂、评注本、OCR 或底本未标的资料会继续显示校勘边界。</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '16px' }}>
            {sources.map(([label, href]) => (
              <a key={href} href={href} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', minHeight: '44px', padding: '8px 11px', border: '1px solid rgba(47,113,136,0.2)', borderRadius: '6px', color: 'var(--ac)', fontSize: '12px', textDecoration: 'none' }}>{label} ↗</a>
            ))}
          </div>
        </StatusSection>

        <StatusSection title="使用边界">
          <p>命理内容适合作为传统文化学习和自我复盘提示，不构成医疗、法律、投资、婚恋去留或重大人生决策建议。健康相关不推断疾病、器官、寿命、生育、用药或治疗。</p>
          <p>排盘按历法规则计算，不依赖模型判断。智能解读不可用时，以页面提示为准；如有本地回退，内容由规则生成，不是模型回复。</p>
          <p>分享链接可能含出生时间和地点，请只发给信任的人。详见<Link href="/privacy" style={{ color: 'var(--ac)' }}>隐私说明</Link>与<Link href="/terms" style={{ color: 'var(--ac)' }}>服务说明</Link>。</p>
        </StatusSection>
      </div>
    </main>
  );
}
