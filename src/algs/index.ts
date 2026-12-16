import { BONUS_ALGS, CFOP_LESSONS, COLL_ALGS, ZBLL_ALGS } from './advancedData';
import { F2L_ALGS } from './f2lData';
import { OLL_ALGS } from './ollData';
import { PLL_ALGS } from './pllData';
import type { AlgCategory, AlgEntry } from './types';

export * from './types';
export * from './fingertrickAnalyzer';
export { F2L_ALGS, OLL_ALGS, PLL_ALGS, COLL_ALGS, ZBLL_ALGS, BONUS_ALGS, CFOP_LESSONS };

export const ALL_ALGS: readonly AlgEntry[] = [
  ...F2L_ALGS,
  ...OLL_ALGS,
  ...PLL_ALGS,
  ...COLL_ALGS,
  ...ZBLL_ALGS,
  ...BONUS_ALGS,
];

export const ALG_CATEGORIES: { id: AlgCategory; label: string; count: number; badge: string }[] = [
  { id: 'F2L', label: 'F2L', count: F2L_ALGS.length, badge: 'Full 41' },
  { id: 'OLL', label: 'OLL', count: OLL_ALGS.length, badge: 'Full 57' },
  { id: 'PLL', label: 'PLL', count: PLL_ALGS.length, badge: 'Full 21' },
  { id: 'COLL', label: 'COLL', count: COLL_ALGS.length, badge: '7 Subsets' },
  { id: 'ZBLL', label: 'ZBLL', count: ZBLL_ALGS.length, badge: '1-Look LL' },
  { id: 'WV', label: 'WV', count: BONUS_ALGS.filter((a) => a.category === 'WV').length, badge: 'OLS' },
  { id: 'CMLL', label: 'CMLL', count: BONUS_ALGS.filter((a) => a.category === 'CMLL').length, badge: 'Roux' },
];
