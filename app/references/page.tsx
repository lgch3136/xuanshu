import WorkspaceHeader from '@/components/WorkspaceHeader';
import type { BirthFormState } from '@/components/BirthForm';
import type { BaziSimilarityMode } from '@/lib/references/bazi-similarity';
import { searchParamsToForm } from '@/lib/ziwei/share';
import { getFamousReference } from '@/lib/references';
import ReferenceLibrary from './ReferenceLibrary';

export const metadata = {
  title: '命例参照 · 玄枢',
  description: '带出生资料来源、时间精度与复核状态的紫微斗数和八字参考命例。',
};

interface ReferencesPageProps {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ReferencesPage({ searchParams }: ReferencesPageProps) {
  const resolved = await searchParams;
  const params = new URLSearchParams();
  Object.entries(resolved ?? {}).forEach(([key, value]) => {
    const item = first(value);
    if (item !== undefined) params.set(key, item);
  });
  const ref = params.get('ref');
  const reference = ref ? getFamousReference(ref, Number(params.get('revision'))) : undefined;
  const partial = ref ? null : searchParamsToForm(params);
  const initialForm: BirthFormState | null = partial ? {
    name: '',
    year: '',
    month: '',
    day: '',
    clockHour: '',
    clockMinute: '',
    timePrecision: 'clock',
    unknownTime: false,
    province: '',
    city: '',
    longitude: 120,
    gender: 'male',
    ...partial,
  } : null;
  const requestedMode = params.get('match');
  const initialMode: BaziSimilarityMode = requestedMode === 'day-master'
    || requestedMode === 'day-pillar'
    || requestedMode === 'month-branch'
    ? requestedMode
    : 'overall';
  const initialView = params.get('view') === 'browse' ? 'browse' : 'finder';

  return (
    <>
    <WorkspaceHeader />
    <main className="reference-page">
      <header className="reference-page-header">
        <div>
          <h1>命例结构检索</h1>
          <p>生辰相似不等于人生相同。对照资料来源、可比柱数与结构差异。</p>
        </div>
      </header>
      {ref && !reference && <p role="alert">该命例或资料版本不可用，请重新选择。</p>}
      <ReferenceLibrary
        key={JSON.stringify([reference?.id, reference?.revision, initialForm, initialView, initialMode, params.get('q')])}
        initialReference={reference}
        initialForm={initialForm}
        initialMode={initialMode}
        initialView={initialView}
        initialQuery={params.get('q') ?? ''}
      />
    </main>
    </>
  );
}
