import type { BaziPillar, BaziAuxiliaryPillar, ElementName } from '@/lib/bazi/types';

type Pillar = BaziPillar | BaziAuxiliaryPillar;

export function TenGodMark({ value, element }: { value: string; element?: ElementName }) {
  return (
    <small className="bazi-ten-god" data-ten-god={value} data-element={element} title={element ? `${element} · ${value}` : value}>
      {value || '—'}
    </small>
  );
}

function Glyph({ pillar, part, pending }: { pillar: Pillar; part: 'stem' | 'branch'; pending: boolean }) {
  const element = part === 'stem' ? pillar.stemElement : pillar.branchElement;
  return (
    <div className="bazi-glyph">
      <b data-element={element}>{pillar[part]}</b>
      {!pending && <TenGodMark value={part === 'stem' ? pillar.tenGodStem : pillar.tenGodBranch} element={element} />}
    </div>
  );
}

const qiOrder = ['本气', '中气', '余气'] as const;

export default function BaziPillars({ pillars, unknownTime = false }: { pillars: Pillar[]; unknownTime?: boolean }) {
  const dayPending = pillars.some(p => p.key === 'day' && p.isApproximate);
  const omitted = (p: Pillar) => unknownTime && p.key === 'time';
  return (
    <div className="bazi-table-wrap" data-count={pillars.length}>
      <table className="bazi-pillar-table" aria-label="八字四柱排盘表">
        <colgroup>
          <col className="bazi-row-heading" />
          {pillars.map(pillar => <col key={pillar.key} data-kind={'subLabel' in pillar ? 'aux' : pillar.key} />)}
        </colgroup>
        <thead>
          <tr>
            <th scope="col">四柱</th>
            {pillars.map(pillar => (
              <th key={pillar.key} scope="col" title={omitted(pillar) ? '时辰不详' : 'subLabel' in pillar ? pillar.subLabel : pillar.ganZhi}>
                {pillar.label}
                {omitted(pillar) ? <small>未知</small> : 'isApproximate' in pillar && pillar.isApproximate && <small>暂排</small>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(['stem', 'branch'] as const).map(part => (
            <tr key={part} className="bazi-glyph-row">
              <th scope="row">{part === 'stem' ? '天干' : '地支'}</th>
              {pillars.map(pillar => <td key={pillar.key}>{omitted(pillar) ? '—'
                : <Glyph pillar={pillar} part={part} pending={dayPending} />}</td>)}
            </tr>
          ))}
        </tbody>
        <tbody className="bazi-hidden-rows" aria-label="藏干与十神">
          {qiOrder.map(qi => (
            <tr key={qi}>
              <th scope="row" title={'藏干 · ' + qi}>
                <span>藏干</span>{qi}
              </th>
              {pillars.map(pillar => {
                const item = !omitted(pillar) && pillar.hiddenStemProfiles.find(stem => stem.qi === qi);
                return (
                  <td key={pillar.key}>
                    {item ? (
                      <div className="bazi-hidden-stem" data-element={item.element}>
                        <b>{item.stem}</b>{!dayPending && <small>{item.tenGod}</small>}
                      </div>
                    ) : <span className="bazi-gap" aria-label="无">·</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        <tbody className="bazi-secondary-rows">
          {([['lifeStage', '地势'], ['naYin', '纳音'], ['xunKong', '旬空']] as const).map(([field, name]) => (
            <tr key={field} data-field={field}>
              <th scope="row">{name}</th>
              {pillars.map(pillar => <td key={pillar.key}><span>{omitted(pillar) || (dayPending && field === 'lifeStage') ? '—' : pillar[field] || '—'}</span></td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
