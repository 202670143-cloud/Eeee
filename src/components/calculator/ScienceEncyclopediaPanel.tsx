import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bookmark,
  BookmarkCheck,
  Calculator,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  FlaskConical,
  History,
  Layers,
  List,
  RotateCcw,
  Search,
  Sparkles,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import {
  ALL_CHAPTER_ENTRIES,
  ALL_GLOSSARY_TERMS,
  ALL_TIMELINE_EVENTS,
  CHAPTER_BY_ID,
  SCIENCE_VOLUMES,
  TOTAL_ENCYCLOPEDIA_CHAPTERS,
  TOTAL_ENCYCLOPEDIA_EQUATIONS,
  TOTAL_ENCYCLOPEDIA_EXAMPLES,
  TOTAL_ENCYCLOPEDIA_QUIZ_QUESTIONS,
  type EncyclopediaChapter,
  type EncyclopediaDifficulty,
  type EncyclopediaVolume,
} from './scienceEncyclopediaData.ts';

interface ScienceEncyclopediaPanelProps {
  isAr: boolean;
  onInsertCalc?: (token: string) => void;
}

type MainTab = 'volumes' | 'index' | 'glossary' | 'timeline' | 'saved';
type ReaderFontSize = 'sm' | 'md' | 'lg';

interface ReaderState {
  bookmarks: string[];
  completed: string[];
  notes: Record<string, string>;
  lastChapterId: string | null;
  fontSize: ReaderFontSize;
}

const STORAGE_KEY = 'al_madrassa_encyclopedia_v2';

const DEFAULT_STATE: ReaderState = {
  bookmarks: [],
  completed: [],
  notes: {},
  lastChapterId: null,
  fontSize: 'md',
};

function loadReaderState(): ReaderState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<ReaderState>;
    return {
      bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
      completed: Array.isArray(parsed.completed) ? parsed.completed : [],
      notes: parsed.notes && typeof parsed.notes === 'object' ? parsed.notes : {},
      lastChapterId: typeof parsed.lastChapterId === 'string' ? parsed.lastChapterId : null,
      fontSize: parsed.fontSize === 'sm' || parsed.fontSize === 'lg' ? parsed.fontSize : 'md',
    };
  } catch {
    return DEFAULT_STATE;
  }
}

const DIFFICULTY_FILTERS: Array<'all' | EncyclopediaDifficulty> = ['all', 'تأسيسي', 'متوسط', 'متقدم'];

const VOLUME_BAR_COLORS: Record<string, string> = {
  physics: 'bg-sky-500',
  chemistry: 'bg-emerald-500',
  math: 'bg-indigo-500',
  biology: 'bg-teal-500',
  medicine: 'bg-red-500',
  astronomy: 'bg-purple-500',
  earth: 'bg-cyan-600',
  cs: 'bg-violet-500',
  engineering: 'bg-amber-500',
  applied: 'bg-rose-500',
};

export const ScienceEncyclopediaPanel: React.FC<ScienceEncyclopediaPanelProps> = ({
  isAr,
  onInsertCalc,
}) => {
  const [tab, setTab] = useState<MainTab>('volumes');
  const [query, setQuery] = useState('');
  const [selectedVolId, setSelectedVolId] = useState<string | null>(null);
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);
  const [indexVolFilter, setIndexVolFilter] = useState<string>('all');
  const [indexDiffFilter, setIndexDiffFilter] = useState<'all' | EncyclopediaDifficulty>('all');
  const [glossaryQuery, setGlossaryQuery] = useState('');
  const [readerState, setReaderState] = useState<ReaderState>(loadReaderState);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(readerState));
    } catch {
      // Ignore storage quota errors
    }
  }, [readerState]);

  const selectedEntry = selectedChapterId ? CHAPTER_BY_ID[selectedChapterId] ?? null : null;
  const selectedVolume: EncyclopediaVolume | null = selectedVolId
    ? SCIENCE_VOLUMES.find((v) => v.id === selectedVolId) ?? null
    : selectedEntry?.volume ?? null;

  const openChapter = (chapterId: string) => {
    const entry = CHAPTER_BY_ID[chapterId];
    if (!entry) return;
    setSelectedChapterId(chapterId);
    setSelectedVolId(entry.volume.id);
    setQuizAnswers({});
    setReaderState((prev) => ({ ...prev, lastChapterId: chapterId }));
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleBookmark = (chapterId: string) => {
    setReaderState((prev) => {
      const exists = prev.bookmarks.includes(chapterId);
      return {
        ...prev,
        bookmarks: exists
          ? prev.bookmarks.filter((id) => id !== chapterId)
          : [chapterId, ...prev.bookmarks],
      };
    });
  };

  const toggleCompleted = (chapterId: string) => {
    setReaderState((prev) => {
      const exists = prev.completed.includes(chapterId);
      return {
        ...prev,
        completed: exists
          ? prev.completed.filter((id) => id !== chapterId)
          : [...prev.completed, chapterId],
      };
    });
  };

  const updateNote = (chapterId: string, text: string) => {
    setReaderState((prev) => {
      const nextNotes = { ...prev.notes };
      if (text.trim() === '') delete nextNotes[chapterId];
      else nextNotes[chapterId] = text;
      return { ...prev, notes: nextNotes };
    });
  };

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1600);
  };

  const scrollToSection = (sectionDomId: string) => {
    const el = document.getElementById(sectionDomId);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const normalizedQuery = query.trim().toLowerCase();

  const searchResults = useMemo(() => {
    if (!normalizedQuery) return [];
    const results: Array<{
      volume: EncyclopediaVolume;
      chapter: EncyclopediaChapter;
      matchHint: string;
    }> = [];

    for (const { volume, chapter } of ALL_CHAPTER_ENTRIES) {
      let matchHint = '';
      if (
        chapter.titleAr.toLowerCase().includes(normalizedQuery) ||
        chapter.titleEn.toLowerCase().includes(normalizedQuery)
      ) {
        matchHint = isAr ? 'مطابقة في عنوان الفصل' : 'Title match';
      } else if (chapter.summaryAr.toLowerCase().includes(normalizedQuery)) {
        matchHint = isAr ? 'مطابقة في الملخص' : 'Summary match';
      } else if (
        chapter.equations.some(
          (e) =>
            e.label.toLowerCase().includes(normalizedQuery) ||
            e.formula.toLowerCase().includes(normalizedQuery),
        )
      ) {
        const eq = chapter.equations.find(
          (e) =>
            e.label.toLowerCase().includes(normalizedQuery) ||
            e.formula.toLowerCase().includes(normalizedQuery),
        );
        matchHint = eq ? `${isAr ? 'معادلة' : 'Equation'}: ${eq.label}` : '';
      } else if (
        chapter.terms.some(
          (t) =>
            t.ar.toLowerCase().includes(normalizedQuery) ||
            t.en.toLowerCase().includes(normalizedQuery) ||
            (t.defAr?.toLowerCase().includes(normalizedQuery) ?? false),
        )
      ) {
        const tm = chapter.terms.find(
          (t) =>
            t.ar.toLowerCase().includes(normalizedQuery) ||
            t.en.toLowerCase().includes(normalizedQuery) ||
            (t.defAr?.toLowerCase().includes(normalizedQuery) ?? false),
        );
        matchHint = tm ? `${isAr ? 'مصطلح' : 'Term'}: ${tm.ar} (${tm.en})` : '';
      } else if (
        chapter.sections.some(
          (s) =>
            s.heading.toLowerCase().includes(normalizedQuery) ||
            s.body.toLowerCase().includes(normalizedQuery) ||
            (s.bullets?.some((b) => b.toLowerCase().includes(normalizedQuery)) ?? false),
        )
      ) {
        matchHint = isAr ? 'مطابقة في الشرح التفصيلي' : 'Section match';
      } else if (
        chapter.tables?.some(
          (tb) =>
            tb.title.toLowerCase().includes(normalizedQuery) ||
            tb.rows.some((r) => r.some((cell) => cell.toLowerCase().includes(normalizedQuery))),
        )
      ) {
        matchHint = isAr ? 'مطابقة في الجداول المقارنة' : 'Table match';
      } else if (
        chapter.examples.some(
          (ex) =>
            ex.title.toLowerCase().includes(normalizedQuery) ||
            ex.problem.toLowerCase().includes(normalizedQuery),
        )
      ) {
        matchHint = isAr ? 'مطابقة في الأمثلة المحلولة' : 'Worked example match';
      } else if (
        chapter.timeline?.some(
          (ev) =>
            ev.eventAr.toLowerCase().includes(normalizedQuery) ||
            (ev.figure?.toLowerCase().includes(normalizedQuery) ?? false),
        )
      ) {
        matchHint = isAr ? 'مطابقة في الخط الزمني' : 'Timeline match';
      }

      if (matchHint) {
        results.push({ volume, chapter, matchHint });
      }
    }
    return results;
  }, [normalizedQuery, isAr]);

  const filteredIndex = useMemo(() => {
    return ALL_CHAPTER_ENTRIES.filter(({ volume, chapter }) => {
      if (indexVolFilter !== 'all' && volume.id !== indexVolFilter) return false;
      if (indexDiffFilter !== 'all' && chapter.difficulty !== indexDiffFilter) return false;
      return true;
    });
  }, [indexVolFilter, indexDiffFilter]);

  const filteredGlossary = useMemo(() => {
    const gq = glossaryQuery.trim().toLowerCase();
    if (!gq) return ALL_GLOSSARY_TERMS;
    return ALL_GLOSSARY_TERMS.filter(
      (t) =>
        t.ar.toLowerCase().includes(gq) ||
        t.en.toLowerCase().includes(gq) ||
        (t.defAr?.toLowerCase().includes(gq) ?? false),
    );
  }, [glossaryQuery]);

  const proseSizeCls =
    readerState.fontSize === 'sm'
      ? 'text-[13px] leading-6'
      : readerState.fontSize === 'lg'
        ? 'text-[16px] leading-8'
        : 'text-[14.5px] leading-7';

  const completedCount = readerState.completed.length;
  const overallProgressPct = Math.round((completedCount / TOTAL_ENCYCLOPEDIA_CHAPTERS) * 100);
  const lastEntry = readerState.lastChapterId ? CHAPTER_BY_ID[readerState.lastChapterId] : null;

  // --- CHAPTER READER VIEW ---
  if (selectedEntry) {
    const { volume, chapter, globalIndex } = selectedEntry;
    const isBookmarked = readerState.bookmarks.includes(chapter.id);
    const isCompleted = readerState.completed.includes(chapter.id);
    const prevEntry = ALL_CHAPTER_ENTRIES[globalIndex - 1] ?? null;
    const nextEntry = ALL_CHAPTER_ENTRIES[globalIndex + 1] ?? null;
    const noteText = readerState.notes[chapter.id] ?? '';

    const quizCorrectCount = chapter.quiz.reduce((acc, q, idx) => {
      const picked = quizAnswers[`${chapter.id}-${idx}`];
      return acc + (picked === q.correctIndex ? 1 : 0);
    }, 0);
    const quizAnsweredCount = chapter.quiz.reduce((acc, _q, idx) => {
      return acc + (quizAnswers[`${chapter.id}-${idx}`] !== undefined ? 1 : 0);
    }, 0);

    const tocItems = [
      { id: 'enc-sec-summary', label: isAr ? 'ملخص' : 'Summary' },
      { id: 'enc-sec-body', label: isAr ? 'الشرح' : 'Guide' },
      ...(chapter.tables?.length ? [{ id: 'enc-sec-tables', label: isAr ? 'الجداول' : 'Tables' }] : []),
      { id: 'enc-sec-eq', label: isAr ? 'المعادلات' : 'Equations' },
      ...(chapter.constants?.length ? [{ id: 'enc-sec-const', label: isAr ? 'الثوابت' : 'Constants' }] : []),
      { id: 'enc-sec-ex', label: isAr ? 'الأمثلة' : 'Examples' },
      { id: 'enc-sec-app', label: isAr ? 'التطبيقات والأخطاء' : 'Apps & Pitfalls' },
      ...(chapter.timeline?.length || chapter.historyAr
        ? [{ id: 'enc-sec-hist', label: isAr ? 'التاريخ' : 'History' }]
        : []),
      { id: 'enc-sec-terms', label: isAr ? 'المصطلحات' : 'Glossary' },
      { id: 'enc-sec-quiz', label: isAr ? 'اختبار' : 'Quiz' },
      { id: 'enc-sec-notes', label: isAr ? 'ملاحظاتي' : 'Notes' },
    ];

    const summaryClipboard = [
      `${chapter.titleAr} (${chapter.titleEn})`,
      chapter.summaryAr,
      '',
      'أبرز النقاط:',
      ...chapter.keyTakeaways.map((k) => `• ${k}`),
      '',
      'المعادلات الأساسية:',
      ...chapter.equations.map((e) => `• ${e.label}: ${e.formula}`),
    ].join('\n');

    return (
      <div
        ref={scrollContainerRef}
        className="flex flex-col max-h-[78vh] overflow-y-auto px-1 pb-6 text-slate-900 dark:text-slate-100"
        dir={isAr ? 'rtl' : 'ltr'}
      >
        {/* Sticky compact reader toolbar */}
        <div className="sticky top-0 z-20 -mx-1 px-2 py-2.5 mb-3 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setSelectedChapterId(null)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors shrink-0"
            >
              {isAr ? <ArrowRight size={14} /> : <ArrowLeft size={14} />}
              <span>{isAr ? volume.titleAr.replace(/^مجلد\s+/, '') : volume.titleEn}</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Font size toggle */}
            <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-[11px] font-bold">
              {([
                { id: 'sm', label: isAr ? 'ص' : 'A-' },
                { id: 'md', label: isAr ? 'ع' : 'A' },
                { id: 'lg', label: isAr ? 'ك' : 'A+' },
              ] as const).map((sz) => (
                <button
                  key={sz.id}
                  type="button"
                  onClick={() => setReaderState((p) => ({ ...p, fontSize: sz.id }))}
                  className={`px-2 py-1 transition-colors ${
                    readerState.fontSize === sz.id
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                  title={isAr ? 'حجم الخط' : 'Font size'}
                >
                  {sz.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => copyText('chapter-summary', summaryClipboard)}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title={isAr ? 'نسخ ملخص الفصل' : 'Copy summary'}
            >
              {copiedKey === 'chapter-summary' ? <Check size={15} className="text-emerald-600" /> : <Copy size={15} />}
            </button>

            <button
              type="button"
              onClick={() => toggleBookmark(chapter.id)}
              className={`p-1.5 rounded-lg border transition-colors ${
                isBookmarked
                  ? 'border-amber-400 bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title={isAr ? (isBookmarked ? 'إزالة من المحفوظات' : 'حفظ الفصل') : 'Bookmark'}
            >
              {isBookmarked ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
            </button>

            <button
              type="button"
              onClick={() => toggleCompleted(chapter.id)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                isCompleted
                  ? 'border-emerald-500/40 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <CheckCircle2 size={14} />
              <span className="hidden sm:inline">{isAr ? (isCompleted ? 'مكتمل' : 'تحديد كمقروء') : isCompleted ? 'Read' : 'Mark Read'}</span>
            </button>
          </div>
        </div>

        {/* Chapter Header */}
        <div className="mb-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
            <span className={volume.accent}>
              {isAr ? `المجلد ${volume.number}` : `Volume ${volume.number}`}
            </span>
            <span>·</span>
            <span>{chapter.difficulty}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock size={12} />
              {chapter.readingMinutes} {isAr ? 'دقيقة قراءة' : 'min read'}
            </span>
            <span>·</span>
            <span className="tabular-nums">{chapter.equations.length} {isAr ? 'معادلات' : 'eqs'}</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-snug">
            {chapter.titleAr}
          </h2>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1" dir="ltr">
            {chapter.titleEn}
          </p>
        </div>

        {/* Quick Jump TOC */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-4 no-scrollbar">
          {tocItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => scrollToSection(item.id)}
              className="px-2.5 py-1 rounded-md text-[11px] font-bold whitespace-nowrap bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/80 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Summary & Key Takeaways */}
        <section id="enc-sec-summary" className="scroll-mt-16 mb-6 space-y-3">
          <p className={`${proseSizeCls} text-slate-700 dark:text-slate-200`}>{chapter.summaryAr}</p>
          <div className={`rounded-xl border ${volume.border} ${volume.softBg} p-4`}>
            <h3 className={`text-xs font-extrabold mb-2 flex items-center gap-1.5 ${volume.accent}`}>
              <Sparkles size={14} />
              <span>{isAr ? 'أبرز الخلاصات العلمية' : 'Key Takeaways'}</span>
            </h3>
            <ul className="space-y-1.5">
              {chapter.keyTakeaways.map((kt, idx) => (
                <li key={idx} className={`flex items-start gap-2 ${proseSizeCls} text-slate-800 dark:text-slate-100`}>
                  <span className={`mt-2 w-1.5 h-1.5 rounded-full shrink-0 ${VOLUME_BAR_COLORS[volume.id] ?? 'bg-sky-500'}`} />
                  <span>{kt}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Detailed Sections */}
        <section id="enc-sec-body" className="scroll-mt-16 mb-6 space-y-5">
          {chapter.sections.map((sec, idx) => (
            <div key={idx} className="space-y-2">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white border-r-2 border-slate-900 dark:border-white pr-2.5">
                {sec.heading}
              </h3>
              <p className={`${proseSizeCls} text-slate-700 dark:text-slate-300`}>{sec.body}</p>
              {sec.bullets && sec.bullets.length > 0 && (
                <ul className="space-y-1 pr-4 list-disc list-inside text-slate-700 dark:text-slate-300">
                  {sec.bullets.map((b, bIdx) => (
                    <li key={bIdx} className={proseSizeCls}>
                      {b}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </section>

        {/* Structured Comparison Tables */}
        {chapter.tables && chapter.tables.length > 0 && (
          <section id="enc-sec-tables" className="scroll-mt-16 mb-6 space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Table2 size={16} className={volume.accent} />
              <span>{isAr ? 'جداول المقارنة والمرجع السريع' : 'Comparison Tables'}</span>
            </h3>
            {chapter.tables.map((tbl, tIdx) => (
              <div
                key={tIdx}
                className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900/60"
              >
                <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100">
                  {tbl.title}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-slate-50/70 dark:bg-slate-800/40 text-slate-600 dark:text-slate-300">
                        {tbl.headers.map((h, hIdx) => (
                          <th key={hIdx} className="px-3 py-2 font-bold text-start whitespace-nowrap border-b border-slate-200 dark:border-slate-800">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {tbl.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30">
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className={`px-3 py-2 text-slate-700 dark:text-slate-200 ${cIdx === 0 ? 'font-bold text-slate-900 dark:text-white' : ''} tabular-nums`}
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </section>
        )}

        {/* Equations with direct Calculator insertion */}
        <section id="enc-sec-eq" className="scroll-mt-16 mb-6 space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
            <FlaskConical size={16} className={volume.accent} />
            <span>{isAr ? 'القوانين والمعادلات الرياضية' : 'Equations & Formulas'}</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {chapter.equations.map((eq, idx) => {
              const eqKey = `eq-${chapter.id}-${idx}`;
              return (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 flex flex-col justify-between gap-2.5"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                        {eq.label}
                      </span>
                      {eq.unit && (
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums shrink-0" dir="ltr">
                          [{eq.unit}]
                        </span>
                      )}
                    </div>
                    <div
                      dir="ltr"
                      className="font-mono text-sm font-bold text-slate-900 dark:text-white bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 rounded-lg px-3 py-2 text-center select-all tabular-nums overflow-x-auto"
                    >
                      {eq.formula}
                    </div>
                    {eq.variables && (
                      <p className="text-[11.5px] text-slate-600 dark:text-slate-400 leading-relaxed">
                        {eq.variables}
                      </p>
                    )}
                    {eq.derivationAr && (
                      <p className="text-[11.5px] text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-200/70 dark:border-slate-700/60 pt-1.5">
                        {eq.derivationAr}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => copyText(eqKey, eq.formula)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors"
                    >
                      {copiedKey === eqKey ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                      <span>{copiedKey === eqKey ? (isAr ? 'نُسخت' : 'Copied') : isAr ? 'نسخ' : 'Copy'}</span>
                    </button>
                    {eq.calcToken && onInsertCalc && (
                      <button
                        type="button"
                        onClick={() => onInsertCalc(eq.calcToken!)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-slate-900 text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200 transition-colors"
                        title={eq.calcToken}
                      >
                        <Calculator size={12} />
                        <span>{isAr ? 'إدراج في الحاسبة' : 'Insert'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Constants */}
        {chapter.constants && chapter.constants.length > 0 && (
          <section id="enc-sec-const" className="scroll-mt-16 mb-6">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white mb-2">
              {isAr ? 'الثوابت العلمية في هذا الفصل' : 'Key Constants'}
            </h3>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900/50">
              {chapter.constants.map((c, idx) => (
                <div key={idx} className="px-3.5 py-2 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <span className="font-bold text-slate-900 dark:text-white">{c.name}</span>
                    <span className="mx-2 font-mono text-slate-500 dark:text-slate-400" dir="ltr">
                      ({c.symbol})
                    </span>
                  </div>
                  <div className="font-mono font-bold text-slate-800 dark:text-slate-200 shrink-0 tabular-nums" dir="ltr">
                    {c.value} <span className="text-slate-500 font-normal">{c.unit}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Worked Examples */}
        <section id="enc-sec-ex" className="scroll-mt-16 mb-6 space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            {isAr ? 'أمثلة محلولة خطوة بخطوة' : 'Worked Examples'}
          </h3>
          {chapter.examples.map((ex, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 space-y-2.5"
            >
              <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                {isAr ? `مثال ${idx + 1}: ` : `Example ${idx + 1}: `}
                {ex.title}
              </div>
              <p className={`${proseSizeCls} text-slate-700 dark:text-slate-200`}>{ex.problem}</p>
              <ol className="space-y-1.5 border-r-2 border-slate-200 dark:border-slate-700 pr-3">
                {ex.steps.map((step, sIdx) => (
                  <li key={sIdx} className="text-xs sm:text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">
                    <span className="font-mono font-bold text-slate-900 dark:text-white ml-1.5 tabular-nums">
                      {sIdx + 1}.
                    </span>
                    {step}
                  </li>
                ))}
              </ol>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                {isAr ? 'النتيجة النهائية: ' : 'Final Answer: '}
                {ex.answer}
              </div>
            </div>
          ))}
        </section>

        {/* Applications & Pitfalls */}
        <section id="enc-sec-app" className="scroll-mt-16 mb-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2 bg-white dark:bg-slate-900/50">
            <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
              {isAr ? 'تطبيقات واقعية وهندسية' : 'Real-World Applications'}
            </h3>
            <ul className="space-y-1.5 text-xs sm:text-[13px] leading-relaxed text-slate-700 dark:text-slate-300 list-disc list-inside">
              {chapter.applications.map((app, idx) => (
                <li key={idx}>{app}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-amber-300/60 dark:border-amber-700/40 bg-amber-50/60 dark:bg-amber-950/20 p-4 space-y-2">
            <h3 className="text-xs font-extrabold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
              <AlertTriangle size={14} />
              <span>{isAr ? 'أخطاء شائعة وفخاخ الاختبارات' : 'Common Pitfalls'}</span>
            </h3>
            <ul className="space-y-1.5 text-xs sm:text-[13px] leading-relaxed text-amber-950 dark:text-amber-100/90 list-disc list-inside">
              {chapter.pitfalls.map((p, idx) => (
                <li key={idx}>{p}</li>
              ))}
            </ul>
          </div>
        </section>

        {/* History & Timeline */}
        {(chapter.historyAr || (chapter.timeline && chapter.timeline.length > 0)) && (
          <section id="enc-sec-hist" className="scroll-mt-16 mb-6 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <History size={16} className={volume.accent} />
              <span>{isAr ? 'السياق التاريخي ومحطات الاكتشاف' : 'History & Timeline'}</span>
            </h3>
            {chapter.historyAr && (
              <p className={`${proseSizeCls} text-slate-700 dark:text-slate-300`}>{chapter.historyAr}</p>
            )}
            {chapter.timeline && chapter.timeline.length > 0 && (
              <div className="border-r-2 border-slate-200 dark:border-slate-700 pr-4 space-y-2.5">
                {chapter.timeline.map((ev, idx) => (
                  <div key={idx} className="relative">
                    <span className="absolute -right-[21px] top-1.5 w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-500" />
                    <div className="text-xs font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                      {ev.year}
                      {ev.figure && (
                        <span className="font-sans font-semibold text-slate-500 dark:text-slate-400 mr-2">
                          · {ev.figure}
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-300 leading-relaxed">
                      {ev.eventAr}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Glossary */}
        <section id="enc-sec-terms" className="scroll-mt-16 mb-6 space-y-2">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            {isAr ? 'المصطلحات العلمية الأساسية' : 'Key Terms'}
          </h3>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
            {chapter.terms.map((t, idx) => (
              <div key={idx} className="py-2.5 space-y-0.5">
                <div className="flex flex-wrap items-baseline gap-x-2 text-xs">
                  <span className="font-extrabold text-slate-900 dark:text-white">{t.ar}</span>
                  <span className="text-slate-400">·</span>
                  <span className="font-mono text-slate-600 dark:text-slate-400" dir="ltr">
                    {t.en}
                  </span>
                </div>
                {t.defAr && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{t.defAr}</p>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Interactive Self-Check Quiz */}
        <section id="enc-sec-quiz" className="scroll-mt-16 mb-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {isAr ? 'اختبر فهمك (تصحيح فوري)' : 'Self-Check Quiz'}
            </h3>
            {quizAnsweredCount > 0 && (
              <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
                <span className="text-emerald-700 dark:text-emerald-300">
                  {quizCorrectCount}/{chapter.quiz.length}
                </span>
                <button
                  type="button"
                  onClick={() => setQuizAnswers({})}
                  className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                >
                  <RotateCcw size={12} />
                  <span>{isAr ? 'إعادة' : 'Reset'}</span>
                </button>
              </div>
            )}
          </div>

          <div className="space-y-3">
            {chapter.quiz.map((q, qIdx) => {
              const qKey = `${chapter.id}-${qIdx}`;
              const picked = quizAnswers[qKey];
              const isAnswered = picked !== undefined;
              return (
                <div
                  key={qIdx}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 space-y-2.5"
                >
                  <p className="text-xs sm:text-[13px] font-bold text-slate-900 dark:text-white">
                    {qIdx + 1}. {q.question}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {q.options.map((opt, oIdx) => {
                      let cls =
                        'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800';
                      if (isAnswered) {
                        if (oIdx === q.correctIndex) {
                          cls =
                            'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 font-bold';
                        } else if (oIdx === picked) {
                          cls =
                            'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200';
                        } else {
                          cls =
                            'border-slate-200/70 dark:border-slate-800 text-slate-400 dark:text-slate-500';
                        }
                      }
                      return (
                        <button
                          key={oIdx}
                          type="button"
                          disabled={isAnswered}
                          onClick={() => setQuizAnswers((p) => ({ ...p, [qKey]: oIdx }))}
                          className={`text-start px-3 py-2 rounded-lg border text-xs transition-colors ${cls}`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {isAnswered && (
                    <p
                      className={`text-xs leading-relaxed pt-2 border-t border-slate-100 dark:border-slate-800 ${
                        picked === q.correctIndex
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-red-700 dark:text-red-300'
                      }`}
                    >
                      <span className="font-extrabold">
                        {picked === q.correctIndex
                          ? isAr
                            ? 'إجابة صحيحة: '
                            : 'Correct: '
                          : isAr
                            ? 'إجابة غير دقيقة: '
                            : 'Not quite: '}
                      </span>
                      {q.explanation}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Personal Notes */}
        <section id="enc-sec-notes" className="scroll-mt-16 mb-6 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <FileText size={15} className={volume.accent} />
              <span>{isAr ? 'ملاحظاتي الدراسية على هذا الفصل' : 'Personal Study Notes'}</span>
            </h3>
            {noteText && (
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                {isAr ? 'محفوظة محليًا تلقائيًا' : 'Auto-saved'}
              </span>
            )}
          </div>
          <textarea
            value={noteText}
            onChange={(e) => updateNote(chapter.id, e.target.value)}
            rows={3}
            placeholder={
              isAr
                ? 'دوّن ملخصك أو أسئلتك أو أرقام القوانين التي تريد مراجعتها لاحقًا...'
                : 'Write your own notes or reminders for this chapter...'
            }
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/50 px-3.5 py-2.5 text-xs sm:text-[13px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400/50"
          />
        </section>

        {/* Related Chapters */}
        {chapter.relatedIds.length > 0 && (
          <div className="mb-6 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-xs font-extrabold text-slate-600 dark:text-slate-400">
              {isAr ? 'فصول مرتبطة ومكمّلة' : 'Related Chapters'}
            </div>
            <div className="flex flex-wrap gap-2">
              {chapter.relatedIds.map((rid) => {
                const rel = CHAPTER_BY_ID[rid];
                if (!rel) return null;
                return (
                  <button
                    key={rid}
                    type="button"
                    onClick={() => openChapter(rid)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 transition-colors"
                  >
                    {rel.chapter.titleAr}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Prev / Next navigation */}
        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          {prevEntry ? (
            <button
              type="button"
              onClick={() => openChapter(prevEntry.chapter.id)}
              className="text-start p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
            >
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {isAr ? 'الفصل السابق' : 'Previous'}
              </div>
              <div className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1 mt-0.5">
                {prevEntry.chapter.titleAr}
              </div>
            </button>
          ) : (
            <div />
          )}
          {nextEntry ? (
            <button
              type="button"
              onClick={() => openChapter(nextEntry.chapter.id)}
              className="text-end p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
            >
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {isAr ? 'الفصل التالي' : 'Next'}
              </div>
              <div className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1 mt-0.5">
                {nextEntry.chapter.titleAr}
              </div>
            </button>
          ) : (
            <div />
          )}
        </div>
      </div>
    );
  }

  // --- MAIN LIBRARY / BROWSER VIEW ---
  return (
    <div
      ref={scrollContainerRef}
      className="flex flex-col max-h-[78vh] overflow-y-auto px-1 pb-6 text-slate-900 dark:text-slate-100"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      {/* Clean summary metadata strip (zero-pill editorial style) */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold tabular-nums">
          <span>{SCIENCE_VOLUMES.length} {isAr ? 'مجلدات' : 'volumes'}</span>
          <span>·</span>
          <span>{TOTAL_ENCYCLOPEDIA_CHAPTERS} {isAr ? 'فصلًا' : 'chapters'}</span>
          <span>·</span>
          <span>{TOTAL_ENCYCLOPEDIA_EQUATIONS} {isAr ? 'معادلة' : 'equations'}</span>
          <span>·</span>
          <span>{TOTAL_ENCYCLOPEDIA_EXAMPLES} {isAr ? 'مثالًا محلولًا' : 'examples'}</span>
          <span>·</span>
          <span>{TOTAL_ENCYCLOPEDIA_QUIZ_QUESTIONS} {isAr ? 'سؤال اختبار' : 'quiz items'}</span>
        </div>
        {completedCount > 0 && (
          <div className="font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
            {isAr ? `تقدم القراءة: ${completedCount}/${TOTAL_ENCYCLOPEDIA_CHAPTERS} (${overallProgressPct}%)` : `Progress: ${overallProgressPct}%`}
          </div>
        )}
      </div>

      {/* Global Search Bar */}
      <div className="relative mb-3">
        <Search size={16} className="absolute top-1/2 -translate-y-1/2 start-3 text-slate-400 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            isAr
              ? `ابحث في ${SCIENCE_VOLUMES.length} مجلدات عن موضوع أو قانون أو مصطلح أو عالم...`
              : 'Search chapters, equations, tables, terms, or history...'
          }
          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/70 ps-9 pe-9 py-2.5 text-xs sm:text-[13px] font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400/50"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="absolute top-1/2 -translate-y-1/2 end-2.5 p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* Deep Search Results Override */}
      {normalizedQuery ? (
        <div className="space-y-2">
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
            {isAr ? `${searchResults.length} نتيجة مطابقة` : `${searchResults.length} matches`}
          </div>
          {searchResults.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              {isAr ? 'لم يتم العثور على نتائج مطابقة. جرّب كلمة أقصر أو مصطلحًا إنجليزيًا.' : 'No matching entries found.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
              {searchResults.map(({ volume, chapter, matchHint }) => (
                <button
                  key={chapter.id}
                  type="button"
                  onClick={() => openChapter(chapter.id)}
                  className="w-full text-start py-3 px-2 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <span className={volume.accent}>{volume.titleAr}</span>
                    <span>{matchHint}</span>
                  </div>
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {chapter.titleAr}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                    {chapter.summaryAr}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Navigation Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto pb-2 mb-3 border-b border-slate-200 dark:border-slate-800 no-scrollbar">
            {([
              { id: 'volumes', label: isAr ? 'المجلدات' : 'Volumes', icon: Layers },
              { id: 'index', label: isAr ? 'الفهرس الشامل' : 'Index', icon: List },
              { id: 'glossary', label: isAr ? 'القاموس العلمي' : 'Glossary', icon: BookOpen },
              { id: 'timeline', label: isAr ? 'الخط الزمني' : 'Timeline', icon: History },
              {
                id: 'saved',
                label: isAr ? `المحفوظات (${readerState.bookmarks.length + Object.keys(readerState.notes).length})` : 'Saved',
                icon: Bookmark,
              },
            ] as const).map((t) => {
              const Icon = t.icon;
              const active = tab === t.id && !selectedVolId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setSelectedVolId(null);
                    setTab(t.id);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon size={13} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* Selected Volume Drilldown */}
          {selectedVolume && tab === 'volumes' ? (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setSelectedVolId(null)}
                className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              >
                {isAr ? <ArrowRight size={14} /> : <ArrowLeft size={14} />}
                <span>{isAr ? 'العودة إلى رف المجلدات' : 'Back to volumes'}</span>
              </button>

              <div className={`rounded-xl border ${selectedVolume.border} ${selectedVolume.softBg} p-4`}>
                <div className={`text-xs font-extrabold ${selectedVolume.accent} mb-1`}>
                  {isAr ? `المجلد ${selectedVolume.number}` : `Volume ${selectedVolume.number}`}
                </div>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {selectedVolume.titleAr}
                </h2>
                <p className="text-xs text-slate-700 dark:text-slate-300 mt-1">
                  {selectedVolume.taglineAr}
                </p>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
                {selectedVolume.chapters.map((ch, idx) => {
                  const isDone = readerState.completed.includes(ch.id);
                  const isSaved = readerState.bookmarks.includes(ch.id);
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => openChapter(ch.id)}
                      className="w-full text-start py-3.5 px-2 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                          <span>{idx + 1}</span>
                          <span>·</span>
                          <span>{ch.difficulty}</span>
                          <span>·</span>
                          <span>{ch.readingMinutes} {isAr ? 'د' : 'm'}</span>
                          <span>·</span>
                          <span>{ch.equations.length} {isAr ? 'معادلات' : 'eqs'}</span>
                          <span>·</span>
                          <span>{ch.quiz.length} {isAr ? 'أسئلة' : 'quiz'}</span>
                        </div>
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {ch.titleAr}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                          {ch.summaryAr}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 pt-1">
                        {isSaved && <BookmarkCheck size={14} className="text-amber-500" />}
                        {isDone && <CheckCircle2 size={14} className="text-emerald-500" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : tab === 'volumes' ? (
            <div className="space-y-4">
              {/* Continue reading banner */}
              {lastEntry && (
                <button
                  type="button"
                  onClick={() => openChapter(lastEntry.chapter.id)}
                  className="w-full text-start rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 p-3.5 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      {isAr ? 'متابعة القراءة' : 'Continue Reading'}
                    </div>
                    <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate mt-0.5">
                      {lastEntry.chapter.titleAr}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {lastEntry.volume.titleAr}
                    </div>
                  </div>
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white shrink-0">
                    {isAr ? 'فتح ←' : 'Open →'}
                  </span>
                </button>
              )}

              {/* Volume Shelf Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SCIENCE_VOLUMES.map((vol) => {
                  const doneInVol = vol.chapters.filter((c) => readerState.completed.includes(c.id)).length;
                  const pct = Math.round((doneInVol / vol.chapters.length) * 100);
                  const barCls = VOLUME_BAR_COLORS[vol.id] ?? 'bg-sky-500';
                  return (
                    <button
                      key={vol.id}
                      type="button"
                      onClick={() => setSelectedVolId(vol.id)}
                      className="text-start rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-slate-400 dark:hover:border-slate-600 transition-all overflow-hidden flex flex-col justify-between"
                    >
                      <div className={`h-1 w-full ${barCls}`} />
                      <div className="p-4 flex-1 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-bold tabular-nums">
                          <span className={vol.accent}>
                            {isAr ? `المجلد ${vol.number}` : `Vol. ${vol.number}`}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400">
                            {vol.chapters.length} {isAr ? 'فصول' : 'chapters'}
                          </span>
                        </div>
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
                          {vol.titleAr}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                          {vol.taglineAr}
                        </p>
                      </div>
                      <div className="px-4 pb-3">
                        <div className="h-1 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div className={`h-full ${barCls} transition-all`} style={{ width: `${pct}%` }} />
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                          <span>{vol.titleEn}</span>
                          {doneInVol > 0 && <span>{doneInVol}/{vol.chapters.length}</span>}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : tab === 'index' ? (
            <div className="space-y-3">
              {/* Volume & Difficulty Filters */}
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={indexVolFilter}
                  onChange={(e) => setIndexVolFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100"
                >
                  <option value="all">{isAr ? 'كل المجلدات (10)' : 'All Volumes'}</option>
                  {SCIENCE_VOLUMES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.number}. {v.titleAr.replace(/^مجلد\s+/, '')}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1">
                  {DIFFICULTY_FILTERS.map((df) => (
                    <button
                      key={df}
                      type="button"
                      onClick={() => setIndexDiffFilter(df)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                        indexDiffFilter === df
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {df === 'all' ? (isAr ? 'الكل' : 'All') : df}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
                {filteredIndex.map(({ volume, chapter }) => {
                  const isDone = readerState.completed.includes(chapter.id);
                  return (
                    <button
                      key={chapter.id}
                      type="button"
                      onClick={() => openChapter(chapter.id)}
                      className="w-full text-start py-3 px-2 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          <span className={volume.accent}>{volume.titleAr.replace(/^مجلد\s+/, '')}</span>
                          {' · '}
                          {chapter.difficulty}
                          {' · '}
                          <span className="tabular-nums">{chapter.readingMinutes} {isAr ? 'د' : 'm'}</span>
                        </div>
                        <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {chapter.titleAr}
                        </div>
                      </div>
                      {isDone && <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : tab === 'glossary' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  value={glossaryQuery}
                  onChange={(e) => setGlossaryQuery(e.target.value)}
                  placeholder={isAr ? 'تصفية المصطلحات العربية أو الإنجليزية...' : 'Filter glossary terms...'}
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                  {filteredGlossary.length} {isAr ? 'مصطلح' : 'terms'}
                </span>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
                {filteredGlossary.map((t, idx) => (
                  <div key={idx} className="py-2.5 px-1 space-y-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex flex-wrap items-baseline gap-x-2 text-xs">
                        <span className="font-extrabold text-slate-900 dark:text-white">{t.ar}</span>
                        <span className="text-slate-400">·</span>
                        <span className="font-mono text-slate-600 dark:text-slate-400" dir="ltr">
                          {t.en}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => openChapter(t.chapterId)}
                        className={`text-[11px] font-bold hover:underline ${t.volumeAccent}`}
                      >
                        {t.chapterTitleAr}
                      </button>
                    </div>
                    {t.defAr && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{t.defAr}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : tab === 'timeline' ? (
            <div className="space-y-2 pr-4 border-r-2 border-slate-200 dark:border-slate-700">
              {ALL_TIMELINE_EVENTS.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  {isAr ? 'لا توجد أحداث زمنية مسجلة بعد.' : 'No timeline events yet.'}
                </div>
              ) : (
                ALL_TIMELINE_EVENTS.map((ev, idx) => (
                  <div key={idx} className="relative py-2">
                    <span className="absolute -right-[21px] top-3.5 w-2.5 h-2.5 rounded-full bg-slate-900 dark:bg-white ring-4 ring-white dark:ring-slate-900" />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-mono font-extrabold text-slate-900 dark:text-white tabular-nums">
                        {ev.year}
                        {ev.figure && (
                          <span className="font-sans font-semibold text-slate-500 dark:text-slate-400 mr-2">
                            · {ev.figure}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => openChapter(ev.chapterId)}
                        className={`text-[11px] font-bold hover:underline ${ev.volumeAccent}`}
                      >
                        {ev.chapterTitleAr}
                      </button>
                    </div>
                    <p className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-300 leading-relaxed mt-0.5">
                      {ev.eventAr}
                    </p>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Bookmarked chapters */}
              <div className="space-y-2">
                <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
                  {isAr ? `الفصول المحفوظة (${readerState.bookmarks.length})` : `Bookmarks (${readerState.bookmarks.length})`}
                </h3>
                {readerState.bookmarks.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isAr ? 'لم تحفظ أي فصل بعد. اضغط أيقونة الإشارة المرجعية داخل أي فصل.' : 'No bookmarked chapters yet.'}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
                    {readerState.bookmarks.map((cid) => {
                      const entry = CHAPTER_BY_ID[cid];
                      if (!entry) return null;
                      return (
                        <div key={cid} className="py-2.5 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => openChapter(cid)}
                            className="text-start min-w-0 flex-1"
                          >
                            <div className={`text-[11px] font-semibold ${entry.volume.accent}`}>
                              {entry.volume.titleAr}
                            </div>
                            <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                              {entry.chapter.titleAr}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleBookmark(cid)}
                            className="p-1.5 text-slate-400 hover:text-red-500"
                            title={isAr ? 'إزالة' : 'Remove'}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Saved Notes */}
              <div className="space-y-2">
                <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
                  {isAr ? `ملاحظاتي الدراسية (${Object.keys(readerState.notes).length})` : 'Study Notes'}
                </h3>
                {Object.keys(readerState.notes).length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isAr ? 'لا توجد ملاحظات محفوظة بعد.' : 'No saved notes yet.'}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {Object.entries(readerState.notes).map(([cid, text]) => {
                      const entry = CHAPTER_BY_ID[cid];
                      if (!entry) return null;
                      return (
                        <div
                          key={cid}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => openChapter(cid)}
                              className="text-xs font-extrabold text-slate-900 dark:text-white hover:underline"
                            >
                              {entry.chapter.titleAr}
                            </button>
                            <button
                              type="button"
                              onClick={() => updateNote(cid, '')}
                              className="p-1 text-slate-400 hover:text-red-500"
                              title={isAr ? 'حذف الملاحظة' : 'Delete note'}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                          <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                            {text}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
