/**
 * Comprehensive 10-Volume Scientific Encyclopedia Aggregator
 * 100% offline, deterministic, modularized across src/components/calculator/encyclopedia/
 */

export * from './encyclopedia/types.ts';

import type {
  EncyclopediaChapter,
  EncyclopediaTerm,
  EncyclopediaTimelineItem,
  EncyclopediaVolume,
} from './encyclopedia/types.ts';
import { VOL_PHYSICS } from './encyclopedia/volPhysics.ts';
import { VOL_CHEMISTRY } from './encyclopedia/volChemistry.ts';
import { VOL_MATH } from './encyclopedia/volMath.ts';
import { VOL_BIOLOGY } from './encyclopedia/volBiology.ts';
import { VOL_MEDICINE } from './encyclopedia/volMedicine.ts';
import { VOL_ASTRONOMY } from './encyclopedia/volAstronomy.ts';
import { VOL_EARTH } from './encyclopedia/volEarth.ts';
import { VOL_CS } from './encyclopedia/volCs.ts';
import { VOL_ENGINEERING } from './encyclopedia/volEngineering.ts';
import { VOL_APPLIED } from './encyclopedia/volApplied.ts';

export const SCIENCE_VOLUMES: EncyclopediaVolume[] = [
  VOL_PHYSICS,
  VOL_CHEMISTRY,
  VOL_MATH,
  VOL_BIOLOGY,
  VOL_MEDICINE,
  VOL_ASTRONOMY,
  VOL_EARTH,
  VOL_CS,
  VOL_ENGINEERING,
  VOL_APPLIED,
];

export interface FlatChapterEntry {
  volume: EncyclopediaVolume;
  chapter: EncyclopediaChapter;
  globalIndex: number;
}

export const ALL_CHAPTER_ENTRIES: FlatChapterEntry[] = (() => {
  const list: FlatChapterEntry[] = [];
  let idx = 0;
  for (const volume of SCIENCE_VOLUMES) {
    for (const chapter of volume.chapters) {
      list.push({ volume, chapter, globalIndex: idx++ });
    }
  }
  return list;
})();

export const CHAPTER_BY_ID: Record<string, FlatChapterEntry> = Object.fromEntries(
  ALL_CHAPTER_ENTRIES.map((e) => [e.chapter.id, e]),
);

export const TOTAL_ENCYCLOPEDIA_CHAPTERS = ALL_CHAPTER_ENTRIES.length;

export const TOTAL_ENCYCLOPEDIA_EQUATIONS = ALL_CHAPTER_ENTRIES.reduce(
  (sum, entry) => sum + entry.chapter.equations.length,
  0,
);

export const TOTAL_ENCYCLOPEDIA_EXAMPLES = ALL_CHAPTER_ENTRIES.reduce(
  (sum, entry) => sum + entry.chapter.examples.length,
  0,
);

export const TOTAL_ENCYCLOPEDIA_QUIZ_QUESTIONS = ALL_CHAPTER_ENTRIES.reduce(
  (sum, entry) => sum + entry.chapter.quiz.length,
  0,
);

export const TOTAL_ENCYCLOPEDIA_READING_MINUTES = ALL_CHAPTER_ENTRIES.reduce(
  (sum, entry) => sum + entry.chapter.readingMinutes,
  0,
);

export interface AggregatedGlossaryTerm extends EncyclopediaTerm {
  chapterId: string;
  chapterTitleAr: string;
  volumeId: string;
  volumeTitleAr: string;
  volumeAccent: string;
}

export const ALL_GLOSSARY_TERMS: AggregatedGlossaryTerm[] = (() => {
  const seen = new Set<string>();
  const out: AggregatedGlossaryTerm[] = [];
  for (const { volume, chapter } of ALL_CHAPTER_ENTRIES) {
    for (const term of chapter.terms) {
      const key = `${term.ar.trim().toLowerCase()}|${term.en.trim().toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        ...term,
        chapterId: chapter.id,
        chapterTitleAr: chapter.titleAr,
        volumeId: volume.id,
        volumeTitleAr: volume.titleAr,
        volumeAccent: volume.accent,
      });
    }
  }
  return out.sort((a, b) => a.ar.localeCompare(b.ar, 'ar'));
})();

export interface AggregatedTimelineEvent extends EncyclopediaTimelineItem {
  sortYear: number;
  chapterId: string;
  chapterTitleAr: string;
  volumeId: string;
  volumeTitleAr: string;
  volumeAccent: string;
}

function parseTimelineYear(raw: string): number {
  const cleaned = raw.replace(/,/g, '');
  const isBce = /ق\.م|BCE|BC/i.test(cleaned);
  const match = cleaned.match(/-?\d+(\.\d+)?/);
  if (!match) return 9999;
  const num = parseFloat(match[0]);
  if (/مليار|billion/i.test(cleaned)) return -num * 1e9;
  if (/مليون|million/i.test(cleaned)) return -num * 1e6;
  return isBce ? -num : num;
}

export const ALL_TIMELINE_EVENTS: AggregatedTimelineEvent[] = (() => {
  const out: AggregatedTimelineEvent[] = [];
  for (const { volume, chapter } of ALL_CHAPTER_ENTRIES) {
    if (!chapter.timeline?.length) continue;
    for (const item of chapter.timeline) {
      out.push({
        ...item,
        sortYear: parseTimelineYear(item.year),
        chapterId: chapter.id,
        chapterTitleAr: chapter.titleAr,
        volumeId: volume.id,
        volumeTitleAr: volume.titleAr,
        volumeAccent: volume.accent,
      });
    }
  }
  return out.sort((a, b) => a.sortYear - b.sortYear);
})();
