export type AlgCategory =
  | 'F2L'
  | 'OLL'
  | 'PLL'
  | 'COLL'
  | 'ZBLL'
  | 'WV'
  | 'CMLL';

export type SkillLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'Elite';

export interface AlgEntry {
  id: string;
  name: string;
  category: AlgCategory;
  subset: string;
  level: SkillLevel;
  alg: string;
  altAlg?: string;
  grip: string;
  regrips: number;
  recognition: string;
  memoTip: string;
  tpsTip: string;
}

export interface FingertrickStep {
  token: string;
  finger: string;
  hand: 'R' | 'L' | 'Both';
  note?: string;
}

export interface AlgAnalysis {
  tokens: string[];
  htmCount: number;
  triggers: string[];
  steps: FingertrickStep[];
  ergonomicGrade: 'S' | 'A' | 'B' | 'C';
  is2Gen: boolean;
  isRUF: boolean;
}

export interface CfopLesson {
  id: string;
  stage: 'Cross' | 'F2L' | 'OLL' | 'PLL' | 'Look-Ahead' | 'TPS & Fingertricks';
  level: SkillLevel;
  title: string;
  summary: string;
  keyRules: string[];
  drill: string;
  exampleAlg?: string;
}
