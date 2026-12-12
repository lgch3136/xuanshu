import type { BaziSimilarCase, ElementName, PillarKey } from '@/lib/bazi/types';
import type { BaziSimilarityCoverage, BaziSimilarityMode } from './bazi-similarity';

export interface BaziReferenceTargetPillar {
  key: PillarKey;
  label: string;
  isApproximate?: boolean;
  ganZhi: string;
  tenGodStem: string;
  tenGodBranch: string;
}

export interface BaziReferenceSearchResponse {
  mode: BaziSimilarityMode;
  coverage: BaziSimilarityCoverage;
  target: {
    pillars: BaziReferenceTargetPillar[];
    dayMaster: {
      stem: string;
      element: ElementName;
      title: string;
    };
    monthCommand: {
      branch: string;
      mainTenGod: string;
      season: string;
    };
    elements: Array<{
      name: ElementName;
      percent: number;
    }>;
    unknownTime: boolean;
  };
  matches: BaziSimilarCase[];
}
