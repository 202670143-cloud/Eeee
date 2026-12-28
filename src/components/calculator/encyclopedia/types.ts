export type EncyclopediaDifficulty = 'تأسيسي' | 'متوسط' | 'متقدم';

export interface EncyclopediaSection {
  heading: string;
  body: string;
  bullets?: string[];
}

export interface EncyclopediaTable {
  title: string;
  headers: string[];
  rows: string[][];
}

export interface EncyclopediaEquation {
  label: string;
  formula: string;
  unit?: string;
  variables?: string;
  derivationAr?: string;
  /** Valid calculator expression inserted directly into the calculator when clicked */
  calcToken?: string;
}

export interface EncyclopediaConstant {
  name: string;
  symbol: string;
  value: string;
  unit: string;
}

export interface EncyclopediaExample {
  title: string;
  problem: string;
  steps: string[];
  answer: string;
}

export interface EncyclopediaTerm {
  en: string;
  ar: string;
  defAr?: string;
}

export interface EncyclopediaTimelineItem {
  year: string;
  eventAr: string;
  figure?: string;
}

export interface EncyclopediaQuizItem {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface EncyclopediaChapter {
  id: string;
  titleAr: string;
  titleEn: string;
  difficulty: EncyclopediaDifficulty;
  readingMinutes: number;
  summaryAr: string;
  keyTakeaways: string[];
  sections: EncyclopediaSection[];
  tables?: EncyclopediaTable[];
  equations: EncyclopediaEquation[];
  constants?: EncyclopediaConstant[];
  examples: EncyclopediaExample[];
  applications: string[];
  pitfalls: string[];
  timeline?: EncyclopediaTimelineItem[];
  historyAr?: string;
  terms: EncyclopediaTerm[];
  quiz: EncyclopediaQuizItem[];
  relatedIds: string[];
}

export interface EncyclopediaVolume {
  id: string;
  number: number;
  titleAr: string;
  titleEn: string;
  taglineAr: string;
  accent: string;
  border: string;
  softBg: string;
  chapters: EncyclopediaChapter[];
}
