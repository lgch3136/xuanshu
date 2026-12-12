/** @deprecated Use ReferenceSourceCard for provenance-aware reference cases. */
import ReferenceSourceCard from '@/components/ReferenceSourceCard';
import type { FamousReference } from '@/lib/references';

export default function FamousPersonCard({ person }: { person: FamousReference }) {
  return <ReferenceSourceCard reference={person} />;
}
