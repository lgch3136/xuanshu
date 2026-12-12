import BaziPageClient from '@/components/BaziPageClient';
import { redirect } from 'next/navigation';
import { generateBaziChart } from '@/lib/bazi/algorithm';
import { parseBaziBirthInfo } from '@/lib/bazi/request';
import { formToBirthInfo, searchParamsToForm } from '@/lib/ziwei/share';
import type { BaziInsight } from '@/lib/bazi/types';
import type { BirthFormState } from '@/components/BirthForm';
import { getShanghaiDateTimeParts } from '@/lib/shared/shanghai-date';
import { isCompleteBirthForm } from '@/lib/shared/birth-form-validation';
import { observationFields, readObservation } from '@/lib/bazi/observation';
import { getBaziNatalChatKey } from '@/lib/bazi/chat-context';
import {
  canonicalizeFamousReference,
  famousReferenceToBirthInfo,
  getFamousReference,
  type FamousReference,
} from '@/lib/references';
import { findSimilarBaziReferences } from '@/lib/references/bazi-similarity';

const BAZI_INSIGHT_IDS: BaziInsight['id'][] = ['temperament', 'career', 'relationship', 'timing'];

interface BaziPageProps {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

function getSingleParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function toUrlSearchParams(params: Record<string, string | string[] | undefined> | undefined) {
  const next = new URLSearchParams();
  if (!params) return next;
  for (const [key, value] of Object.entries(params)) {
    const single = getSingleParam(value);
    if (single != null) next.set(key, single);
  }
  return next;
}

function normalizeInsightId(value: string | null | undefined): BaziInsight['id'] {
  return BAZI_INSIGHT_IDS.find(id => id === value) ?? 'temperament';
}

function referenceToForm(reference: FamousReference): BirthFormState {
  const canonical = canonicalizeFamousReference(reference);
  return {
    name: reference.name,
    year: String(canonical.sourceLocal.year),
    month: String(canonical.sourceLocal.month),
    day: String(canonical.sourceLocal.day),
    clockHour: canonical.sourceLocal.hour === undefined ? '' : String(canonical.sourceLocal.hour),
    clockMinute: canonical.sourceLocal.minute === undefined ? '' : String(canonical.sourceLocal.minute),
    timePrecision: reference.birth.precision === 'rounded' ? 'shichen' : 'clock',
    unknownTime: canonical.unknownTime,
    province: '',
    city: reference.birth.place.label,
    longitude: reference.birth.place.longitude,
    gender: reference.gender,
  };
}

export default async function BaziPage({ searchParams }: BaziPageProps) {
  const resolvedParams = await searchParams;
  const params = toUrlSearchParams(resolvedParams);
  const referenceId = params.get('ref');
  const revision = params.get('revision');
  const reference = referenceId && (revision === null || /^\d+$/.test(revision))
    ? getFamousReference(referenceId, revision === null ? undefined : Number(revision))
    : undefined;
  if (referenceId && !reference) redirect('/references');
  const data = searchParamsToForm(params);
  const form: BirthFormState = reference ? referenceToForm(reference) : {
    name: '', year: '', month: '', day: '', clockHour: '', clockMinute: '',
    timePrecision: 'clock', unknownTime: false, province: '', city: '', longitude: 120, gender: 'male',
    ...data,
  };
  if (!reference && !isCompleteBirthForm(form)) {
    redirect('/chart?view=bazi&intent=edit');
  }
  const now = getShanghaiDateTimeParts();
  const observation = readObservation(params, now);
  const parsed = parseBaziBirthInfo({
    ...(reference ? famousReferenceToBirthInfo(reference) : formToBirthInfo(form)),
    ...observationFields(observation ?? now),
  });
  if ('error' in parsed) redirect(reference ? '/references' : '/chart?view=bazi&intent=edit');
  const chart = generateBaziChart(parsed.birthInfo);
  return (
    <BaziPageClient
      key={getBaziNatalChatKey(chart)}
      initialChart={{ ...chart, similarCases: findSimilarBaziReferences(chart) }}
      initialForm={form}
      invalidObservation={!observation}
      initialInsightId={normalizeInsightId(params.get('insight'))}
    />
  );
}
