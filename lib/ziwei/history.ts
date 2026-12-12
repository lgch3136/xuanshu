'use client';

import { useBirthHistoryStore } from '@/lib/shared/birth-history-storage';

export {
  isSameBirthHistoryForm as isSameHistoryForm,
  parseHistory,
  type StoredBirthHistoryEntry as HistoryEntry,
} from '@/lib/shared/birth-history';

export function useHistory() {
  return useBirthHistoryStore().recent;
}
