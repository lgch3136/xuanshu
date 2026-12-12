import type { BaziChart } from './types';

export function estimatedLuckStart(birth: BaziChart['birthInfo']) {
  return Boolean(birth.unknownTime || birth.clockHour === undefined
    || (birth.sourceTimePrecision && birth.sourceTimePrecision !== 'minute'));
}

// Ten-god labels depend on the day stem, even on otherwise certain pillars.
export function baziCertainty(chart: Pick<BaziChart, 'birthInfo' | 'elementBasis' | 'pillars'>) {
  const { birthInfo, pillars } = chart;
  const unknownTime = Boolean(birthInfo.unknownTime || chart.elementBasis === 'three-pillars-estimate');
  const dayPending = Boolean(pillars[2].isApproximate);
  const monthPending = Boolean(pillars[1].isApproximate);
  const estimatedStart = unknownTime || estimatedLuckStart(birthInfo);
  return { unknownTime, dayPending, monthPending, estimatedStart };
}
