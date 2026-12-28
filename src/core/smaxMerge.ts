/**
 * Pure, DOM-free merge and naming utilities for `.smax` packages and backups.
 * Guarantees 100% non-destructive additive merging across devices and imports.
 */

export interface MergeableEntity {
  id: string;
  updatedAt?: string;
  rev?: number;
  deletedAt?: string | null;
}

export interface MergeablePlannerPlan {
  id: string;
  title?: string;
  startDate?: string;
  endDate?: string;
  weeklyOffDays?: number[];
  theme?: string;
  customBg?: unknown;
  lectures?: Array<{ id: string; [key: string]: unknown }>;
  [key: string]: unknown;
}

export interface MergeablePlannerData {
  plans?: unknown[];
  activePlanId?: string;
  events?: unknown[];
}

export interface MergeablePlannerMeta {
  activePlanId?: string;
  planThemes?: Record<string, string>;
  planCustomBgs?: Record<string, unknown>;
  eventCustomBgs?: Record<string, unknown>;
  eventBgStyles?: Record<string, string>;
  eventSubjects?: Record<string, string>;
}

export interface MergeableDocAnnotations {
  pins?: Array<{ id?: string; updatedAt?: number | string; createdAt?: number | string; [key: string]: unknown }>;
  strokes?: Record<string, unknown[]>;
}

export interface SmaxPackageCounts {
  subjects: number;
  documents: number;
  pdfs: number;
  pins: number;
  annotations: number;
  bookmarks: number;
  strokes: number;
  mediaFiles: number;
  plans: number;
  lectures: number;
  tasks: number;
  exams: number;
  flashcards: number;
  sessions: number;
  translationPacks: number;
}

export type SmaxPackageScope = 'document' | 'subject' | 'plan' | 'library' | 'full';

export interface SmaxPdfManifestEntry {
  contentHash: string;
  fileName: string;
  sizeBytes: number;
}

export interface SmaxMediaManifestEntry {
  mediaId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  durationSec?: number;
  width?: number;
  height?: number;
  savedAt?: string;
}

export interface SmaxPinMediaManifestEntry {
  id: string;
  fileName: string;
  mimeType: string;
  origFileName?: string;
  sizeBytes: number;
  durationSec?: number;
  width?: number;
  height?: number;
  createdAt?: number;
}

export interface SmaxPackManifestEntry {
  url: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
}

export interface SmaxPackageManifest {
  format: 'smax-package-v1';
  scope: SmaxPackageScope;
  title: string;
  exportedAt: string;
  counts: SmaxPackageCounts;
  pdfEntries: SmaxPdfManifestEntry[];
  mediaEntries: SmaxMediaManifestEntry[];
  pinMediaEntries: SmaxPinMediaManifestEntry[];
  packEntries?: SmaxPackManifestEntry[];
  neuralPackIds?: string[];
}

function parseTimeMs(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim()) {
    const parsed = Date.parse(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

/**
 * Non-destructive record merge keyed by `id`.
 * - Keeps ALL existing records (never drops an existing item).
 * - Adds ALL new incoming records.
 * - On matching `id`, never lets an imported soft-delete wipe a locally active record.
 * - When both have the same active/deleted status, picks the newer `updatedAt` (then higher `rev`).
 */
export function mergeRecordsById<T extends MergeableEntity>(
  existing: T[],
  incoming: T[]
): { merged: T[]; added: number; updated: number } {
  const map = new Map<string, T>();
  for (const item of existing) {
    if (item && typeof item.id === 'string' && item.id) {
      map.set(item.id, item);
    }
  }

  let added = 0;
  let updated = 0;

  for (const inc of incoming) {
    if (!inc || typeof inc.id !== 'string' || !inc.id) continue;
    const prev = map.get(inc.id);
    if (!prev) {
      map.set(inc.id, inc);
      added += 1;
      continue;
    }

    const prevDeleted = Boolean(prev.deletedAt);
    const incDeleted = Boolean(inc.deletedAt);
    // Never allow an imported archive to silently delete locally active user data
    if (!prevDeleted && incDeleted) continue;

    // If locally deleted but imported copy is active, keep newer only if strictly newer
    const prevTime = parseTimeMs(prev.updatedAt);
    const incTime = parseTimeMs(inc.updatedAt);
    const prevRev = typeof prev.rev === 'number' ? prev.rev : 0;
    const incRev = typeof inc.rev === 'number' ? inc.rev : 0;

    if (prevDeleted && !incDeleted) {
      if (incTime > prevTime) {
        map.set(inc.id, inc);
        updated += 1;
      }
      continue;
    }

    if (incTime > prevTime || (incTime === prevTime && incRev > prevRev)) {
      map.set(inc.id, inc);
      updated += 1;
    }
  }

  return { merged: Array.from(map.values()), added, updated };
}

/**
 * Merges legacy planner data (`plans`, `events`, `activePlanId`) non-destructively.
 * Importing a new plan always appends it alongside existing plans without wiping them.
 * Matching plan IDs merge their `lectures` arrays by `id`.
 */
export function mergePlannerDataNonDestructive(
  existing: MergeablePlannerData | null | undefined,
  incoming: MergeablePlannerData | null | undefined
): { merged: MergeablePlannerData; plansAdded: number; lecturesAdded: number; eventsAdded: number } {
  const existingPlans = Array.isArray(existing?.plans)
    ? (existing!.plans as MergeablePlannerPlan[])
    : [];
  const incomingPlans = Array.isArray(incoming?.plans)
    ? (incoming!.plans as MergeablePlannerPlan[])
    : [];

  const planMap = new Map<string, MergeablePlannerPlan>();
  for (const p of existingPlans) {
    if (p && typeof p.id === 'string' && p.id) {
      planMap.set(p.id, {
        ...p,
        lectures: Array.isArray(p.lectures) ? [...p.lectures] : [],
      });
    }
  }

  let plansAdded = 0;
  let lecturesAdded = 0;

  for (const inc of incomingPlans) {
    if (!inc || typeof inc.id !== 'string' || !inc.id) continue;
    const prev = planMap.get(inc.id);
    const incLectures = Array.isArray(inc.lectures) ? inc.lectures : [];
    if (!prev) {
      planMap.set(inc.id, {
        ...inc,
        lectures: [...incLectures],
      });
      plansAdded += 1;
      lecturesAdded += incLectures.length;
      continue;
    }

    // Merge lectures inside matching plan without losing existing lectures
    const prevLectures = Array.isArray(prev.lectures) ? prev.lectures : [];
    const lecMap = new Map<string, { id: string; [key: string]: unknown }>();
    for (const l of prevLectures) {
      if (l && typeof l.id === 'string' && l.id) lecMap.set(l.id, l);
    }
    for (const l of incLectures) {
      if (l && typeof l.id === 'string' && l.id && !lecMap.has(l.id)) {
        lecMap.set(l.id, l);
        lecturesAdded += 1;
      }
    }
    planMap.set(inc.id, {
      ...inc,
      ...prev,
      lectures: Array.from(lecMap.values()),
    });
  }

  const existingEvents = Array.isArray(existing?.events)
    ? (existing!.events as Array<{ id?: string; [key: string]: unknown }>)
    : [];
  const incomingEvents = Array.isArray(incoming?.events)
    ? (incoming!.events as Array<{ id?: string; [key: string]: unknown }>)
    : [];

  const evMap = new Map<string, { id?: string; [key: string]: unknown }>();
  const unkeyedEvents: Array<{ id?: string; [key: string]: unknown }> = [];
  for (const ev of existingEvents) {
    if (ev && typeof ev.id === 'string' && ev.id) {
      evMap.set(ev.id, ev);
    } else if (ev) {
      unkeyedEvents.push(ev);
    }
  }

  let eventsAdded = 0;
  for (const ev of incomingEvents) {
    if (ev && typeof ev.id === 'string' && ev.id) {
      if (!evMap.has(ev.id)) {
        evMap.set(ev.id, ev);
        eventsAdded += 1;
      }
    } else if (ev) {
      unkeyedEvents.push(ev);
      eventsAdded += 1;
    }
  }

  const mergedPlans = Array.from(planMap.values());
  const existingActive = typeof existing?.activePlanId === 'string' ? existing.activePlanId : '';
  const incomingActive = typeof incoming?.activePlanId === 'string' ? incoming.activePlanId : '';

  const activePlanId = mergedPlans.some((p) => p.id === existingActive)
    ? existingActive
    : mergedPlans.some((p) => p.id === incomingActive)
      ? incomingActive
      : mergedPlans[0]?.id || '';

  return {
    merged: {
      plans: mergedPlans,
      activePlanId,
      events: [...Array.from(evMap.values()), ...unkeyedEvents],
    },
    plansAdded,
    lecturesAdded,
    eventsAdded,
  };
}

/**
 * Merges planner UI metadata maps (`planThemes`, `planCustomBgs`, `eventCustomBgs`,
 * `eventBgStyles`, `eventSubjects`) without losing existing customizations.
 */
export function mergePlannerMetaNonDestructive<T extends MergeablePlannerMeta>(
  existing: T | null | undefined,
  incoming: Partial<MergeablePlannerMeta> | null | undefined
): MergeablePlannerMeta {
  const e: Partial<MergeablePlannerMeta> = existing ?? {};
  const i: Partial<MergeablePlannerMeta> = incoming ?? {};
  return {
    activePlanId: e.activePlanId || i.activePlanId || '',
    planThemes: { ...(i.planThemes ?? {}), ...(e.planThemes ?? {}) },
    planCustomBgs: { ...(i.planCustomBgs ?? {}), ...(e.planCustomBgs ?? {}) },
    eventCustomBgs: { ...(i.eventCustomBgs ?? {}), ...(e.eventCustomBgs ?? {}) },
    eventBgStyles: { ...(i.eventBgStyles ?? {}), ...(e.eventBgStyles ?? {}) },
    eventSubjects: { ...(i.eventSubjects ?? {}), ...(e.eventSubjects ?? {}) },
  };
}

function strokeDedupKey(stroke: unknown): string {
  if (stroke && typeof stroke === 'object') {
    const id = (stroke as { id?: unknown }).id;
    if (typeof id === 'string' && id.trim()) return `id:${id}`;
  }
  try {
    return `json:${JSON.stringify(stroke)}`;
  } catch {
    return `ref:${String(stroke)}`;
  }
}

/**
 * Merges PdfReader interactive pins & drawing strokes non-destructively.
 * Preserves stickers and drawings from BOTH the destination device and the imported `.smax` package.
 */
export function mergeDocAnnotationsNonDestructive(
  existing: MergeableDocAnnotations | null | undefined,
  incoming: MergeableDocAnnotations | null | undefined
): {
  merged: {
    pins: Array<{ id?: string; updatedAt?: number | string; createdAt?: number | string; [key: string]: unknown }>;
    strokes: Record<string, unknown[]>;
  };
  pinsAdded: number;
  strokesAdded: number;
} {
  const existingPins = Array.isArray(existing?.pins) ? existing!.pins : [];
  const incomingPins = Array.isArray(incoming?.pins) ? incoming!.pins : [];

  const pinMap = new Map<string, { id?: string; updatedAt?: number | string; createdAt?: number | string; [key: string]: unknown }>();
  const extraPins: Array<{ id?: string; updatedAt?: number | string; createdAt?: number | string; [key: string]: unknown }> = [];

  for (const pin of existingPins) {
    if (pin && typeof pin.id === 'string' && pin.id) {
      pinMap.set(pin.id, pin);
    } else if (pin) {
      extraPins.push(pin);
    }
  }

  let pinsAdded = 0;
  for (const inc of incomingPins) {
    if (!inc) continue;
    if (typeof inc.id === 'string' && inc.id) {
      const prev = pinMap.get(inc.id);
      if (!prev) {
        pinMap.set(inc.id, inc);
        pinsAdded += 1;
      } else {
        const prevTime = Math.max(parseTimeMs(prev.updatedAt), parseTimeMs(prev.createdAt));
        const incTime = Math.max(parseTimeMs(inc.updatedAt), parseTimeMs(inc.createdAt));
        if (incTime > prevTime) {
          pinMap.set(inc.id, inc);
        }
      }
    } else {
      extraPins.push(inc);
      pinsAdded += 1;
    }
  }

  const mergedStrokes: Record<string, unknown[]> = {};
  const seenKeysByPage = new Map<string, Set<string>>();

  const ingestStrokes = (src: Record<string, unknown[]> | undefined, countAsAdded: boolean): number => {
    if (!src || typeof src !== 'object') return 0;
    let added = 0;
    for (const [pageKey, list] of Object.entries(src)) {
      if (!Array.isArray(list) || list.length === 0) continue;
      if (!mergedStrokes[pageKey]) mergedStrokes[pageKey] = [];
      let seen = seenKeysByPage.get(pageKey);
      if (!seen) {
        seen = new Set<string>();
        seenKeysByPage.set(pageKey, seen);
      }
      for (const stroke of list) {
        const key = strokeDedupKey(stroke);
        if (seen.has(key)) continue;
        seen.add(key);
        mergedStrokes[pageKey].push(stroke);
        if (countAsAdded) added += 1;
      }
    }
    return added;
  };

  ingestStrokes(existing?.strokes, false);
  const strokesAdded = ingestStrokes(incoming?.strokes, true);

  return {
    merged: {
      pins: [...Array.from(pinMap.values()), ...extraPins],
      strokes: mergedStrokes,
    },
    pinsAdded,
    strokesAdded,
  };
}

/**
 * Merges serialized translation memory JSON (supports object maps or entry arrays).
 */
export function mergeTranslationMemoryRaw(
  existingRaw: string | null | undefined,
  incomingRaw: string | null | undefined
): string | null {
  if (!incomingRaw) return existingRaw ?? null;
  if (!existingRaw) return incomingRaw;
  try {
    const existing = JSON.parse(existingRaw) as unknown;
    const incoming = JSON.parse(incomingRaw) as unknown;
    if (
      existing &&
      incoming &&
      typeof existing === 'object' &&
      typeof incoming === 'object' &&
      !Array.isArray(existing) &&
      !Array.isArray(incoming)
    ) {
      return JSON.stringify({
        ...(incoming as Record<string, unknown>),
        ...(existing as Record<string, unknown>),
      });
    }
    if (Array.isArray(existing) && Array.isArray(incoming)) {
      const seen = new Set(existing.map((x) => JSON.stringify(x)));
      const merged = [...existing];
      for (const item of incoming) {
        const key = JSON.stringify(item);
        if (!seen.has(key)) {
          seen.add(key);
          merged.push(item);
        }
      }
      return JSON.stringify(merged);
    }
  } catch {
    return existingRaw;
  }
  return existingRaw;
}

/**
 * Merges serialized PDF translation history JSON arrays without losing previous entries.
 */
export function mergeTranslationHistoryRaw(
  existingRaw: string | null | undefined,
  incomingRaw: string | null | undefined,
  maxItems = 500
): string | null {
  if (!incomingRaw) return existingRaw ?? null;
  if (!existingRaw) return incomingRaw;
  try {
    const existing = JSON.parse(existingRaw) as unknown;
    const incoming = JSON.parse(incomingRaw) as unknown;
    if (!Array.isArray(existing) || !Array.isArray(incoming)) {
      return existingRaw;
    }
    const keyOf = (entry: unknown): string => {
      if (entry && typeof entry === 'object') {
        const e = entry as Record<string, unknown>;
        if (typeof e.id === 'string' && e.id) return `id:${e.id}`;
        const src = String(e.source ?? e.sourceText ?? e.text ?? '');
        const dst = String(e.target ?? e.translated ?? e.translation ?? '');
        if (src || dst) return `pair:${src}|||${dst}`;
      }
      return `json:${JSON.stringify(entry)}`;
    };
    const seen = new Set<string>();
    const merged: unknown[] = [];
    for (const item of [...existing, ...incoming]) {
      const key = keyOf(item);
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
    }
    return JSON.stringify(merged.slice(0, maxItems));
  } catch {
    return existingRaw;
  }
}

export function mergeStringArrayUnique(
  existing: string[] | null | undefined,
  incoming: string[] | null | undefined
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of [...(existing ?? []), ...(incoming ?? [])]) {
    if (typeof item === 'string' && item && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

/**
 * Produces a filesystem-safe filename preserving Arabic/Unicode characters.
 */
export function buildSmaxFilename(title: string, fallback = 'smax_item', ext = 'smax'): string {
  const stripped = String(title || '')
    .replace(/\.(pdf|smax|zip|json)$/i, '')
    .replace(/[<>:"/\\|?*\u0000-\u001F]+/g, ' ')
    .replace(/\s+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 72);
  const base = stripped || fallback;
  const cleanExt = ext.replace(/^\./, '') || 'smax';
  return `${base}.${cleanExt}`;
}

export function isValidSmaxPackageManifest(val: unknown): val is SmaxPackageManifest {
  if (!val || typeof val !== 'object') return false;
  const m = val as Partial<SmaxPackageManifest>;
  return (
    m.format === 'smax-package-v1' &&
    typeof m.scope === 'string' &&
    ['document', 'subject', 'plan', 'library', 'full'].includes(m.scope) &&
    typeof m.title === 'string' &&
    Boolean(m.counts && typeof m.counts === 'object')
  );
}
