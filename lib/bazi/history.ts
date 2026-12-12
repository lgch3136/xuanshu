'use client';

import { useBirthHistoryStore } from '@/lib/shared/birth-history-storage';

export {
  buildBaziHistoryLabel,
  isSameBaziHistoryEntry,
  isSameBirthHistoryForm as isSameBaziForm,
  parseBaziHistory,
  type BaziHistoryEntry,
} from '@/lib/shared/birth-history';

export function useBaziHistory() {
  return useBirthHistoryStore().bazi;
}
