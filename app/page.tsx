import HomeWorkspace from '@/components/HomeWorkspace';
import { todayAlmanac } from '@/lib/shared/almanac';

export const dynamic = 'force-dynamic';
export const metadata = { alternates: { canonical: '/' } };

export default function HomePage() {
  return <HomeWorkspace today={todayAlmanac()} />;
}
