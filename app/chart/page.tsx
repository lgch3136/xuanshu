import ChartPageClient from '@/components/ChartPageClient';

interface ChartPageProps {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

export default async function ChartPage({ searchParams }: ChartPageProps) {
  const resolvedParams = await searchParams;
  return <ChartPageClient searchParams={resolvedParams} />;
}
