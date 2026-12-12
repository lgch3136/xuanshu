import { evidenceForField, type FamousReference, type FamousEvidenceKind } from '@/lib/references';

export const EVIDENCE_LABELS: Record<FamousEvidenceKind, string> = {
  official_record: '出生记录',
  self_report: '本人自述',
  reliable_biography: '可靠传记',
  reliable_date_only: '日期可靠',
  internet_rumor: '网络传闻',
  rectification: '校时反推',
};

const FIELD_LABELS = { date: '日期', time: '时刻', place: '地点', gender: '性别' };

export function getReferencePrecisionLabel(reference: FamousReference) {
  if (reference.birth.precision === 'unknown') return '时辰未知';
  if (reference.birth.precision === 'rounded') return `约 ${reference.birth.localTime}`;
  if (reference.birth.precision === 'range') return '时间范围';
  if (reference.birth.precision === 'hour') return '小时记录';
  if (reference.birth.precision === 'shichen') return '时辰记录';
  return reference.birth.localTime ?? '时间待核';
}

export default function ReferenceSourceCard({ reference }: { reference: FamousReference }) {
  const primaryEvidence = evidenceForField(reference, reference.birth.precision === 'unknown' ? 'date' : 'time');
  return (
    <article className="reference-source-card">
      <div className="reference-source-head">
        <div>
          <span>{primaryEvidence ? EVIDENCE_LABELS[primaryEvidence.kind] : '来源待核'}</span>
          <strong>{reference.name}</strong>
        </div>
        <em data-status={reference.editorial.status}>{getReferencePrecisionLabel(reference)}</em>
      </div>
      <p>{reference.birth.localDate} · {reference.birth.place.label} · {reference.birth.timeZone}</p>
      <p>{reference.description}</p>
      {reference.birth.precision === 'unknown' && <p>仅有出生日期。日柱可能跨日，紫微宫位仅为暂排。</p>}
      {reference.birth.precision !== 'minute' && reference.birth.precision !== 'unknown' && (
        <p>时刻为估计值。时柱和紫微宫位待核，匹配不计时柱。</p>
      )}
      <details>
        <summary>来源与精度</summary>
        {reference.evidence.map(item => (
          <div key={`${item.url}:${item.fields.join(',')}`}>
            <a href={item.url} target="_blank" rel="noreferrer">{item.publisher} · {item.title}</a>
            <p>{EVIDENCE_LABELS[item.kind]} · {item.fields.map(field => FIELD_LABELS[field]).join('、')}</p>
            <p>{item.citationNote}</p>
          </div>
        ))}
        <small>资料版本 {reference.revision} · 复核日期 {reference.editorial.reviewedAt}</small>
      </details>
    </article>
  );
}
