/**
 * Custom `.smax` sharable package engine (ZIP container with `.smax` extension).
 *
 * Supports exporting & non-destructively merging:
 * - Single PDF document + ALL stickers/pins, drawings/strokes, annotations, bookmarks, media blobs
 * - Specific Subject + all its PDFs (with stickers/media/strokes), tasks, exams, lectures, flashcards
 * - Specific Study Plan + lectures, tasks, exams, plannerData slice, and theme/background metadata
 * - Whole Library (all subjects, PDFs, stickers, annotations, bookmarks, flashcards)
 * - Full App Data (+ optional offline Bergamot translation packs)
 *
 * Every import strictly performs an additive MERGE — never wipes existing user data.
 */

import JSZip from 'jszip';
import type {
  AiConversation,
  Annotation,
  AppSettings,
  Bookmark,
  DocumentMeta,
  ExamItem,
  Flashcard,
  LectureItem,
  ReadingState,
  SemesterItem,
  StudyPlanItem,
  StudySession,
  Subject,
  TaskItem,
} from '../contract/types.ts';
import { nowIsoUtc } from '../contract/uuid.ts';
import {
  PDF_ANNOTATIONS_STORE,
  PDF_PIN_MEDIA_STORE,
  flushNativeWorkspaceMirror,
  getAllEntities,
  getKvValue,
  getMediaBlob,
  getPdfBytes,
  loadSettings,
  openLocalDb,
  openPdfAnnotationsDbSafe,
  readAllCursorEntries,
  readPlannerDataForBackup,
  saveMediaBlob,
  savePdfBytes,
  saveSettings,
  setKvValue,
  txPromise,
  waitTx,
  writePlannerDataFromBackup,
  type EntityStoreName,
  type ExportedPlannerData,
  type ExportedTranslationLocalData,
} from './db.ts';
import {
  isNativeFsAvailable,
  nativeSaveDocStrokes,
  nativeSavePinMediaBlob,
  toSafeVaultKey,
} from './nativeFileVault.ts';
import {
  getVaultAsset,
  listVaultAssetUrls,
  saveVaultAsset,
} from './neuralPackVault.ts';
import {
  BERGAMOT_CACHE_NAME,
  NEURAL_PACKS_STORAGE_KEY,
  getInstalledNeuralPacks,
} from './neuralTranslator.ts';
import { PLANNER_META_KV_KEY, type PlannerMetaRecord } from './plannerDb.ts';
import {
  inspectBackupFile,
  readTranslationLocalData,
  restoreBackupFile,
  writeTranslationLocalData,
  type InspectedBackupFile,
} from './selectiveBackup.ts';
import {
  buildSmaxFilename,
  isValidSmaxPackageManifest,
  mergeDocAnnotationsNonDestructive,
  mergePlannerMetaNonDestructive,
  mergeRecordsById,
  mergeStringArrayUnique,
  type MergeableDocAnnotations,
  type MergeableEntity,
  type MergeablePlannerMeta,
  type SmaxMediaManifestEntry,
  type SmaxPackManifestEntry,
  type SmaxPackageCounts,
  type SmaxPackageManifest,
  type SmaxPackageScope,
  type SmaxPdfManifestEntry,
  type SmaxPinMediaManifestEntry,
} from './smaxMerge.ts';

export type {
  SmaxPackageCounts,
  SmaxPackageManifest,
  SmaxPackageScope,
};

export interface SmaxPdfAnnotationEntry {
  docId: string;
  pins: unknown[];
  strokes: Record<string, unknown[]>;
}

export interface SmaxPackageDataPayload {
  semesters?: SemesterItem[];
  studyPlans?: StudyPlanItem[];
  lectures?: LectureItem[];
  subjects?: Subject[];
  documents?: DocumentMeta[];
  tasks?: TaskItem[];
  exams?: ExamItem[];
  sessions?: StudySession[];
  flashcards?: Flashcard[];
  aiConversations?: AiConversation[];
  readingStates?: ReadingState[];
  annotations?: Annotation[];
  bookmarks?: Bookmark[];
  plannerMeta?: Partial<PlannerMetaRecord> | null;
  plannerData?: ExportedPlannerData | null;
  pdfAnnotations?: SmaxPdfAnnotationEntry[];
  settings?: Partial<AppSettings>;
  translationData?: ExportedTranslationLocalData | null;
}

export interface SmaxArchiveBuildInput {
  scope: SmaxPackageScope;
  title: string;
  data: SmaxPackageDataPayload;
  pdfs?: Array<{ contentHash: string; bytes: ArrayBuffer | Uint8Array }>;
  media?: Array<{
    mediaId: string;
    mimeType: string;
    bytes: ArrayBuffer | Uint8Array;
    durationSec?: number;
    width?: number;
    height?: number;
    savedAt?: string;
  }>;
  pinMedia?: Array<{
    id: string;
    mimeType: string;
    origFileName?: string;
    bytes: ArrayBuffer | Uint8Array;
    durationSec?: number;
    width?: number;
    height?: number;
    createdAt?: number;
  }>;
  packs?: Array<{
    url: string;
    contentType: string;
    bytes: ArrayBuffer | Uint8Array;
  }>;
  neuralPackIds?: string[];
}

export interface ParsedSmaxPackage {
  manifest: SmaxPackageManifest;
  data: SmaxPackageDataPayload;
  zip: JSZip;
}

export interface InspectedSmaxOrBackup {
  kind: 'smax' | 'legacy_backup';
  fileName: string;
  smax?: ParsedSmaxPackage;
  backup?: InspectedBackupFile;
}

export interface SmaxMergeImportResult {
  scope: SmaxPackageScope | 'legacy_backup';
  title: string;
  subjectsAdded: number;
  docsAdded: number;
  docsMerged: number;
  pdfsAdded: number;
  pinsAdded: number;
  strokesAdded: number;
  mediaAdded: number;
  annotationsAdded: number;
  bookmarksAdded: number;
  plansAdded: number;
  lecturesAdded: number;
  tasksAdded: number;
  examsAdded: number;
  flashcardsAdded: number;
  packEntriesRestored: number;
}

export interface SmaxExportResult {
  blob: Blob;
  filename: string;
  manifest: SmaxPackageManifest;
}

function toUint8(bytes: ArrayBuffer | Uint8Array): Uint8Array {
  return bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
}

function countStrokes(entries: SmaxPdfAnnotationEntry[] | undefined): number {
  if (!Array.isArray(entries)) return 0;
  let total = 0;
  for (const e of entries) {
    if (!e?.strokes || typeof e.strokes !== 'object') continue;
    for (const list of Object.values(e.strokes)) {
      if (Array.isArray(list)) total += list.length;
    }
  }
  return total;
}

function countPins(entries: SmaxPdfAnnotationEntry[] | undefined): number {
  if (!Array.isArray(entries)) return 0;
  return entries.reduce((sum, e) => sum + (Array.isArray(e?.pins) ? e.pins.length : 0), 0);
}

/**
 * Pure archive builder returning raw `.smax` ZIP bytes (safe in both Browser and Node tests).
 * Binary assets (PDFs, images, audio, video, offline models) use `STORE` for speed & low mobile RAM.
 */
export async function createSmaxArchiveUint8Array(
  input: SmaxArchiveBuildInput
): Promise<{ bytes: Uint8Array; manifest: SmaxPackageManifest }> {
  const zip = new JSZip();

  const pdfEntries: SmaxPdfManifestEntry[] = [];
  for (const pdf of input.pdfs ?? []) {
    if (!pdf?.contentHash) continue;
    const u8 = toUint8(pdf.bytes);
    if (u8.byteLength === 0) continue;
    const fileName = `pdfs/${toSafeVaultKey(pdf.contentHash)}.pdf`;
    zip.file(fileName, u8, { compression: 'STORE' });
    pdfEntries.push({
      contentHash: pdf.contentHash,
      fileName,
      sizeBytes: u8.byteLength,
    });
  }

  const mediaEntries: SmaxMediaManifestEntry[] = [];
  for (const m of input.media ?? []) {
    if (!m?.mediaId) continue;
    const u8 = toUint8(m.bytes);
    if (u8.byteLength === 0) continue;
    const fileName = `media/${toSafeVaultKey(m.mediaId)}.bin`;
    zip.file(fileName, u8, { compression: 'STORE' });
    mediaEntries.push({
      mediaId: m.mediaId,
      fileName,
      mimeType: m.mimeType || 'application/octet-stream',
      sizeBytes: u8.byteLength,
      durationSec: m.durationSec,
      width: m.width,
      height: m.height,
      savedAt: m.savedAt || nowIsoUtc(),
    });
  }

  const pinMediaEntries: SmaxPinMediaManifestEntry[] = [];
  for (const pm of input.pinMedia ?? []) {
    if (!pm?.id) continue;
    const u8 = toUint8(pm.bytes);
    if (u8.byteLength === 0) continue;
    const fileName = `pin_media/${toSafeVaultKey(pm.id)}.bin`;
    zip.file(fileName, u8, { compression: 'STORE' });
    pinMediaEntries.push({
      id: pm.id,
      fileName,
      mimeType: pm.mimeType || 'application/octet-stream',
      origFileName: pm.origFileName,
      sizeBytes: u8.byteLength,
      durationSec: pm.durationSec,
      width: pm.width,
      height: pm.height,
      createdAt: pm.createdAt ?? Date.now(),
    });
  }

  const packEntries: SmaxPackManifestEntry[] = [];
  for (let i = 0; i < (input.packs ?? []).length; i += 1) {
    const p = input.packs![i];
    if (!p?.url) continue;
    const u8 = toUint8(p.bytes);
    if (u8.byteLength === 0) continue;
    const fileName = `bergamot/entry_${packEntries.length}.bin`;
    zip.file(fileName, u8, { compression: 'STORE' });
    packEntries.push({
      url: p.url,
      fileName,
      contentType: p.contentType || 'application/octet-stream',
      sizeBytes: u8.byteLength,
    });
  }

  const d = input.data;
  const counts: SmaxPackageCounts = {
    subjects: Array.isArray(d.subjects) ? d.subjects.length : 0,
    documents: Array.isArray(d.documents) ? d.documents.length : 0,
    pdfs: pdfEntries.length,
    pins: countPins(d.pdfAnnotations),
    annotations: Array.isArray(d.annotations) ? d.annotations.length : 0,
    bookmarks: Array.isArray(d.bookmarks) ? d.bookmarks.length : 0,
    strokes: countStrokes(d.pdfAnnotations),
    mediaFiles: mediaEntries.length + pinMediaEntries.length,
    plans: Array.isArray(d.studyPlans)
      ? d.studyPlans.length
      : Array.isArray(d.plannerData?.plans)
        ? d.plannerData!.plans.length
        : 0,
    lectures: Array.isArray(d.lectures) ? d.lectures.length : 0,
    tasks: Array.isArray(d.tasks) ? d.tasks.length : 0,
    exams: Array.isArray(d.exams) ? d.exams.length : 0,
    flashcards: Array.isArray(d.flashcards) ? d.flashcards.length : 0,
    sessions: Array.isArray(d.sessions) ? d.sessions.length : 0,
    translationPacks: packEntries.length,
  };

  const manifest: SmaxPackageManifest = {
    format: 'smax-package-v1',
    scope: input.scope,
    title: input.title || 'smax',
    exportedAt: nowIsoUtc(),
    counts,
    pdfEntries,
    mediaEntries,
    pinMediaEntries,
    ...(packEntries.length > 0 ? { packEntries } : {}),
    ...(Array.isArray(input.neuralPackIds) && input.neuralPackIds.length > 0
      ? { neuralPackIds: input.neuralPackIds }
      : {}),
  };

  zip.file('data.json', JSON.stringify(d), {
    compression: 'DEFLATE',
    compressionOptions: { level: 3 },
  });
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));

  const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'STORE' });
  return { bytes, manifest };
}

/**
 * Pure `.smax` archive parser safe in both Browser and Node tests.
 */
export async function parseSmaxArchive(
  source: ArrayBuffer | Uint8Array | Blob | File
): Promise<ParsedSmaxPackage> {
  const zip = await JSZip.loadAsync(source);
  const manifestEntry = zip.file('manifest.json');
  const dataEntry = zip.file('data.json');
  if (!manifestEntry || !dataEntry) {
    throw new Error('ملف .smax غير صالح أو ناقص.');
  }

  const manifestRaw = JSON.parse(await manifestEntry.async('string')) as unknown;
  if (!isValidSmaxPackageManifest(manifestRaw)) {
    throw new Error('صيغة ملف .smax غير مدعومة.');
  }

  const dataRaw = JSON.parse(await dataEntry.async('string')) as unknown;
  if (!dataRaw || typeof dataRaw !== 'object') {
    throw new Error('بيانات ملف .smax تالفة.');
  }

  return {
    manifest: manifestRaw,
    data: dataRaw as SmaxPackageDataPayload,
    zip,
  };
}

/**
 * Recursively collects potential media/attachment IDs referenced inside pins or annotations
 * so we never miss a single sticker image, audio note, or video attachment during export.
 */
function collectReferencedIdsFromValue(val: unknown, target: Set<string>, depth = 0): void {
  if (depth > 8 || val == null) return;
  if (typeof val === 'string') {
    if (
      val.length >= 6 &&
      val.length <= 160 &&
      (val.startsWith('pin_media_') ||
        val.startsWith('media_') ||
        val.includes('pin-') ||
        /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(val))
    ) {
      target.add(val);
    }
    return;
  }
  if (Array.isArray(val)) {
    for (const item of val) collectReferencedIdsFromValue(item, target, depth + 1);
    return;
  }
  if (typeof val === 'object') {
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (
        typeof v === 'string' &&
        v.trim() &&
        (k === 'mediaId' || k === 'audioId' || k === 'imageId' || k === 'videoId' || k === 'attachmentId' || k === 'blobId')
      ) {
        target.add(v.trim());
      } else {
        collectReferencedIdsFromValue(v, target, depth + 1);
      }
    }
  }
}

async function readPdfAnnotationEntry(docId: string): Promise<SmaxPdfAnnotationEntry | null> {
  if (!docId || typeof indexedDB === 'undefined') return null;
  try {
    const db = await openPdfAnnotationsDbSafe();
    try {
      if (!db.objectStoreNames.contains(PDF_ANNOTATIONS_STORE)) return null;
      const tx = db.transaction(PDF_ANNOTATIONS_STORE, 'readonly');
      const saved = (await txPromise(tx.objectStore(PDF_ANNOTATIONS_STORE).get(docId))) as
        | { pins?: unknown[]; strokes?: Record<string, unknown[]> }
        | undefined;
      if (!saved || typeof saved !== 'object') return null;
      const pins = Array.isArray(saved.pins) ? saved.pins : [];
      const strokes = saved.strokes && typeof saved.strokes === 'object' ? saved.strokes : {};
      if (pins.length === 0 && Object.keys(strokes).length === 0) return null;
      return { docId, pins, strokes };
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

async function readAllPdfAnnotationEntries(): Promise<SmaxPdfAnnotationEntry[]> {
  if (typeof indexedDB === 'undefined') return [];
  try {
    const db = await openPdfAnnotationsDbSafe();
    try {
      if (!db.objectStoreNames.contains(PDF_ANNOTATIONS_STORE)) return [];
      const tx = db.transaction(PDF_ANNOTATIONS_STORE, 'readonly');
      const entries = await readAllCursorEntries<{
        pins?: unknown[];
        strokes?: Record<string, unknown[]>;
      }>(tx.objectStore(PDF_ANNOTATIONS_STORE));
      return entries
        .filter((e) => e.key)
        .map((e) => ({
          docId: e.key,
          pins: Array.isArray(e.value?.pins) ? e.value.pins : [],
          strokes: e.value?.strokes && typeof e.value.strokes === 'object' ? e.value.strokes : {},
        }))
        .filter((e) => e.pins.length > 0 || Object.keys(e.strokes).length > 0);
    } finally {
      db.close();
    }
  } catch {
    return [];
  }
}

async function readPinMediaByIds(
  ids: Set<string> | null
): Promise<
  Array<{
    id: string;
    mimeType: string;
    origFileName?: string;
    bytes: ArrayBuffer;
    durationSec?: number;
    width?: number;
    height?: number;
    createdAt?: number;
  }>
> {
  if (typeof indexedDB === 'undefined') return [];
  if (ids && ids.size === 0) return [];
  const out: Array<{
    id: string;
    mimeType: string;
    origFileName?: string;
    bytes: ArrayBuffer;
    durationSec?: number;
    width?: number;
    height?: number;
    createdAt?: number;
  }> = [];

  try {
    const db = await openPdfAnnotationsDbSafe();
    try {
      if (!db.objectStoreNames.contains(PDF_PIN_MEDIA_STORE)) return [];
      const tx = db.transaction(PDF_PIN_MEDIA_STORE, 'readonly');
      const store = tx.objectStore(PDF_PIN_MEDIA_STORE);
      const records = ids
        ? await Promise.all(
            Array.from(ids).map(async (id) => {
              const rec = await txPromise(store.get(id)).catch(() => null);
              return rec ? { id, rec } : null;
            })
          )
        : (await readAllCursorEntries<unknown>(store)).map((e) => ({ id: e.key, rec: e.value }));

      for (const entry of records) {
        if (!entry?.rec || typeof entry.rec !== 'object') continue;
        const r = entry.rec as {
          id?: string;
          blob?: Blob;
          mimeType?: string;
          fileName?: string;
          durationSec?: number;
          width?: number;
          height?: number;
          createdAt?: number;
        };
        if (!(r.blob instanceof Blob)) continue;
        const buf = await r.blob.arrayBuffer();
        if (buf.byteLength === 0) continue;
        out.push({
          id: r.id || entry.id,
          mimeType: r.mimeType || r.blob.type || 'application/octet-stream',
          origFileName: r.fileName,
          bytes: buf,
          durationSec: r.durationSec,
          width: r.width,
          height: r.height,
          createdAt: r.createdAt,
        });
      }
    } finally {
      db.close();
    }
  } catch {
    // ignore missing store
  }
  return out;
}

async function readWorkspaceMediaByIds(
  ids: Set<string> | null
): Promise<
  Array<{
    mediaId: string;
    mimeType: string;
    bytes: ArrayBuffer;
    durationSec?: number;
    width?: number;
    height?: number;
    savedAt?: string;
  }>
> {
  const out: Array<{
    mediaId: string;
    mimeType: string;
    bytes: ArrayBuffer;
    durationSec?: number;
    width?: number;
    height?: number;
    savedAt?: string;
  }> = [];

  if (ids) {
    if (ids.size === 0) return [];
    for (const id of ids) {
      const rec = await getMediaBlob(id).catch(() => null);
      if (!rec?.blob) continue;
      const buf = await rec.blob.arrayBuffer();
      if (buf.byteLength === 0) continue;
      out.push({
        mediaId: rec.mediaId,
        mimeType: rec.mimeType || rec.blob.type || 'application/octet-stream',
        bytes: buf,
        durationSec: rec.durationSec,
        width: rec.width,
        height: rec.height,
      });
    }
    return out;
  }

  const db = await openLocalDb();
  const tx = db.transaction('media_blobs', 'readonly');
  const raw = (await txPromise(tx.objectStore('media_blobs').getAll())) as Array<{
    mediaId: string;
    mimeType?: string;
    blob?: Blob;
    durationSec?: number;
    width?: number;
    height?: number;
    savedAt?: string;
  }>;
  for (const rec of raw ?? []) {
    if (!rec?.mediaId || !(rec.blob instanceof Blob)) continue;
    const buf = await rec.blob.arrayBuffer();
    if (buf.byteLength === 0) continue;
    out.push({
      mediaId: rec.mediaId,
      mimeType: rec.mimeType || rec.blob.type || 'application/octet-stream',
      bytes: buf,
      durationSec: rec.durationSec,
      width: rec.width,
      height: rec.height,
      savedAt: rec.savedAt,
    });
  }
  return out;
}

async function gatherPdfsForDocs(
  docs: DocumentMeta[]
): Promise<Array<{ contentHash: string; bytes: ArrayBuffer }>> {
  const seenHashes = new Set<string>();
  const pdfs: Array<{ contentHash: string; bytes: ArrayBuffer }> = [];
  for (const doc of docs) {
    if (!doc?.contentHash || seenHashes.has(doc.contentHash)) continue;
    const bytes = await getPdfBytes(doc.contentHash).catch(() => null);
    if (!bytes || bytes.byteLength === 0) continue;
    seenHashes.add(doc.contentHash);
    pdfs.push({ contentHash: doc.contentHash, bytes });
  }
  return pdfs;
}

async function gatherOfflineTranslationPacks(
  onProgress?: (labelAr: string, labelEn: string) => void
): Promise<{
  packs: Array<{ url: string; contentType: string; bytes: ArrayBuffer }>;
  neuralPackIds: string[];
}> {
  const installed = await getInstalledNeuralPacks().catch(() => new Set<string>());
  const neuralPackIds = Array.from(installed).filter((id): id is string => typeof id === 'string');

  const collectedUrls = new Set<string>();
  const vaultUrls = await listVaultAssetUrls().catch(() => []);
  for (const url of vaultUrls) {
    if (url) collectedUrls.add(url);
  }

  let legacyCache: Cache | null = null;
  if (typeof caches !== 'undefined') {
    try {
      const names = await caches.keys();
      if (names.includes(BERGAMOT_CACHE_NAME)) {
        legacyCache = await caches.open(BERGAMOT_CACHE_NAME);
        const requests = await legacyCache.keys();
        for (const req of requests) {
          if (req.url) collectedUrls.add(req.url);
        }
      }
    } catch {
      legacyCache = null;
    }
  }

  const allUrls = Array.from(collectedUrls);
  const packs: Array<{ url: string; contentType: string; bytes: ArrayBuffer }> = [];
  for (let i = 0; i < allUrls.length; i += 1) {
    const url = allUrls[i];
    onProgress?.(
      `جاري ضم حزم الترجمة (${i + 1}/${allUrls.length})...`,
      `Bundling offline translation packs (${i + 1}/${allUrls.length})...`
    );
    let buf: ArrayBuffer | null = null;
    let contentType = 'application/octet-stream';
    const fromVault = await getVaultAsset(url).catch(() => null);
    if (fromVault) {
      buf = fromVault.bytes;
      contentType = fromVault.contentType || contentType;
    } else if (legacyCache) {
      try {
        const res = await legacyCache.match(url);
        if (res) {
          buf = await res.arrayBuffer();
          contentType = res.headers.get('content-type') || contentType;
        }
      } catch {
        buf = null;
      }
    }
    if (buf && buf.byteLength > 0) {
      packs.push({ url, contentType, bytes: buf });
    }
  }

  return { packs, neuralPackIds };
}

/**
 * 1. Export a single PDF document + ALL its stickers/pins, drawings/strokes,
 *    annotations, bookmarks, reading state, and attached media blobs as `.smax`.
 */
export async function exportDocumentSmaxPackage(
  docId: string,
  options?: {
    fallbackDoc?: Partial<DocumentMeta> & { id: string; name?: string };
    fallbackPdfBytes?: ArrayBuffer | Uint8Array | null;
  }
): Promise<SmaxExportResult> {
  const allDocs = await getAllEntities<DocumentMeta>('documents', false);
  const foundDoc = allDocs.find((d) => d.id === docId) ?? null;

  const doc = foundDoc ?? (options?.fallbackDoc as DocumentMeta | undefined);
  if (!doc) {
    throw new Error('لم يتم العثور على المستند.');
  }

  const [allSubjects, allAnnotations, allBookmarks, allReadingStates, pdfAnnEntry] =
    await Promise.all([
      getAllEntities<Subject>('subjects', false),
      getAllEntities<Annotation>('annotations', false),
      getAllEntities<Bookmark>('bookmarks', false),
      getAllEntities<ReadingState>('reading_states', false),
      readPdfAnnotationEntry(doc.id),
    ]);

  const docAnnotations = allAnnotations.filter((a) => a.documentId === doc.id);
  const docBookmarks = allBookmarks.filter((b) => b.documentId === doc.id);
  const docReadingStates = allReadingStates.filter((r) => r.documentId === doc.id);
  const linkedSubject = doc.subjectId
    ? allSubjects.filter((s) => s.id === doc.subjectId)
    : [];

  // Collect PDF bytes from DB/native vault or fallback bytes passed from open reader
  const pdfs: Array<{ contentHash: string; bytes: ArrayBuffer }> = [];
  if (doc.contentHash) {
    const dbBytes = await getPdfBytes(doc.contentHash).catch(() => null);
    if (dbBytes && dbBytes.byteLength > 0) {
      pdfs.push({ contentHash: doc.contentHash, bytes: dbBytes });
    }
  }
  if (pdfs.length === 0 && options?.fallbackPdfBytes) {
    const u8 = toUint8(options.fallbackPdfBytes);
    if (u8.byteLength > 0) {
      const hash = doc.contentHash || `doc_${toSafeVaultKey(doc.id)}`;
      const copied = u8.slice().buffer as ArrayBuffer;
      pdfs.push({ contentHash: hash, bytes: copied });
    }
  }

  // Also check if reader stored annotations under doc.name as fallback key
  const pdfAnnotationEntries: SmaxPdfAnnotationEntry[] = [];
  if (pdfAnnEntry) pdfAnnotationEntries.push(pdfAnnEntry);
  if (!pdfAnnEntry && doc.name && doc.name !== doc.id) {
    const byName = await readPdfAnnotationEntry(doc.name);
    if (byName) pdfAnnotationEntries.push({ ...byName, docId: doc.id });
  }

  // Collect ALL media/pin-media IDs referenced in stickers, pins, and annotations
  const mediaIds = new Set<string>();
  collectReferencedIdsFromValue(docAnnotations, mediaIds);
  collectReferencedIdsFromValue(pdfAnnotationEntries, mediaIds);

  const [media, pinMedia] = await Promise.all([
    readWorkspaceMediaByIds(mediaIds),
    readPinMediaByIds(mediaIds),
  ]);

  const title = doc.name || 'مستند';
  const { bytes, manifest } = await createSmaxArchiveUint8Array({
    scope: 'document',
    title,
    data: {
      subjects: linkedSubject,
      documents: foundDoc ? [foundDoc] : [doc],
      annotations: docAnnotations,
      bookmarks: docBookmarks,
      readingStates: docReadingStates,
      pdfAnnotations: pdfAnnotationEntries,
    },
    pdfs,
    media,
    pinMedia,
  });

  return {
    blob: new Blob([bytes.buffer as ArrayBuffer], { type: 'application/octet-stream' }),
    filename: buildSmaxFilename(title, 'smax_document', 'smax'),
    manifest,
  };
}

/**
 * 2. Export a single Subject + ALL its PDFs (with stickers/pins/media/strokes),
 *    tasks, exams, lectures, flashcards, bookmarks, and annotations as `.smax`.
 */
export async function exportSubjectSmaxPackage(subjectId: string): Promise<SmaxExportResult> {
  const [
    allSubjects,
    allDocs,
    allAnnotations,
    allBookmarks,
    allReadingStates,
    allTasks,
    allExams,
    allLectures,
    allFlashcards,
  ] = await Promise.all([
    getAllEntities<Subject>('subjects', false),
    getAllEntities<DocumentMeta>('documents', false),
    getAllEntities<Annotation>('annotations', false),
    getAllEntities<Bookmark>('bookmarks', false),
    getAllEntities<ReadingState>('reading_states', false),
    getAllEntities<TaskItem>('tasks', false),
    getAllEntities<ExamItem>('exams', false),
    getAllEntities<LectureItem>('lectures', false),
    getAllEntities<Flashcard>('flashcards', false),
  ]);

  const subject = allSubjects.find((s) => s.id === subjectId);
  if (!subject) {
    throw new Error('لم يتم العثور على المادة الدراسية.');
  }

  const subDocs = allDocs.filter((d) => d.subjectId === subject.id);
  const subDocIds = new Set(subDocs.map((d) => d.id));
  const subAnnotations = allAnnotations.filter((a) => subDocIds.has(a.documentId));
  const subBookmarks = allBookmarks.filter((b) => subDocIds.has(b.documentId));
  const subReadingStates = allReadingStates.filter((r) => subDocIds.has(r.documentId));
  const subTasks = allTasks.filter((t) => t.subjectId === subject.id);
  const subExams = allExams.filter(
    (e) => e.subjectId === subject.id || (e.subjectName && e.subjectName.trim() === subject.name.trim())
  );
  const subLectures = allLectures.filter(
    (l) => l.subjectId === subject.id || (l.subjectName && l.subjectName.trim() === subject.name.trim())
  );
  const subCards = allFlashcards.filter(
    (c) => c.subjectId === subject.id || (c.documentId && subDocIds.has(c.documentId))
  );

  const pdfAnnotationEntries: SmaxPdfAnnotationEntry[] = [];
  for (const doc of subDocs) {
    const entry = await readPdfAnnotationEntry(doc.id);
    if (entry) pdfAnnotationEntries.push(entry);
  }

  const mediaIds = new Set<string>();
  collectReferencedIdsFromValue(subAnnotations, mediaIds);
  collectReferencedIdsFromValue(pdfAnnotationEntries, mediaIds);

  const [pdfs, media, pinMedia] = await Promise.all([
    gatherPdfsForDocs(subDocs),
    readWorkspaceMediaByIds(mediaIds),
    readPinMediaByIds(mediaIds),
  ]);

  const { bytes, manifest } = await createSmaxArchiveUint8Array({
    scope: 'subject',
    title: subject.name,
    data: {
      subjects: [subject],
      documents: subDocs,
      annotations: subAnnotations,
      bookmarks: subBookmarks,
      readingStates: subReadingStates,
      tasks: subTasks,
      exams: subExams,
      lectures: subLectures,
      flashcards: subCards,
      pdfAnnotations: pdfAnnotationEntries,
    },
    pdfs,
    media,
    pinMedia,
  });

  return {
    blob: new Blob([bytes.buffer as ArrayBuffer], { type: 'application/octet-stream' }),
    filename: buildSmaxFilename(subject.name, 'smax_subject', 'smax'),
    manifest,
  };
}

/**
 * 3. Export a single Study Plan + its lectures, linked tasks/exams, legacy plannerData slice,
 *    and custom theme/background metadata as `.smax`.
 */
export async function exportPlanSmaxPackage(planId: string): Promise<SmaxExportResult> {
  const [allPlans, allLectures, allTasks, allExams, plannerMeta, legacyPlanner] = await Promise.all([
    getAllEntities<StudyPlanItem>('study_plans', false),
    getAllEntities<LectureItem>('lectures', false),
    getAllEntities<TaskItem>('tasks', false),
    getAllEntities<ExamItem>('exams', false),
    getKvValue<Partial<PlannerMetaRecord>>(PLANNER_META_KV_KEY),
    readPlannerDataForBackup(),
  ]);

  const dbPlan = allPlans.find((p) => p.id === planId) ?? null;
  const legacyPlans = Array.isArray(legacyPlanner?.plans)
    ? (legacyPlanner!.plans as Array<{ id?: string; title?: string; [key: string]: unknown }>)
    : [];
  const legacyPlan = legacyPlans.find((p) => p?.id === planId) ?? null;

  if (!dbPlan && !legacyPlan) {
    throw new Error('لم يتم العثور على الخطة الدراسية.');
  }

  const title = dbPlan?.name || legacyPlan?.title || 'خطة دراسية';
  const planLectures = allLectures.filter((l) => l.planId === planId);
  const planSemesterId = dbPlan?.semesterId ?? null;
  const planTasks = planSemesterId
    ? allTasks.filter((t) => !t.semesterId || t.semesterId === planSemesterId)
    : allTasks;
  const planExams = planSemesterId
    ? allExams.filter((e) => !e.semesterId || e.semesterId === planSemesterId)
    : allExams;

  const slicedMeta: Partial<PlannerMetaRecord> = {
    activePlanId: planId,
    planThemes: plannerMeta?.planThemes?.[planId]
      ? { [planId]: plannerMeta.planThemes[planId] }
      : {},
    planCustomBgs: plannerMeta?.planCustomBgs?.[planId]
      ? { [planId]: plannerMeta.planCustomBgs[planId] }
      : {},
    eventCustomBgs: plannerMeta?.eventCustomBgs ?? {},
    eventBgStyles: plannerMeta?.eventBgStyles ?? {},
    eventSubjects: plannerMeta?.eventSubjects ?? {},
  };

  const slicedLegacy: ExportedPlannerData | null = legacyPlan
    ? {
        activePlanId: planId,
        plans: [legacyPlan],
        events: Array.isArray(legacyPlanner?.events) ? legacyPlanner!.events : [],
      }
    : null;

  const { bytes, manifest } = await createSmaxArchiveUint8Array({
    scope: 'plan',
    title,
    data: {
      studyPlans: dbPlan ? [dbPlan] : [],
      lectures: planLectures,
      tasks: planTasks,
      exams: planExams,
      plannerMeta: slicedMeta,
      plannerData: slicedLegacy,
    },
  });

  return {
    blob: new Blob([bytes.buffer as ArrayBuffer], { type: 'application/octet-stream' }),
    filename: buildSmaxFilename(title, 'smax_plan', 'smax'),
    manifest,
  };
}

/**
 * 4. Export the entire Library (all subjects, all PDFs with stickers/pins/media/strokes,
 *    annotations, bookmarks, reading states, flashcards) as `.smax`.
 */
export async function exportLibrarySmaxPackage(
  onProgress?: (labelAr: string, labelEn: string) => void
): Promise<SmaxExportResult> {
  onProgress?.('جاري تجهيز ملفات المكتبة والملصقات...', 'Preparing library and stickers...');
  const [
    semesters,
    subjects,
    documents,
    annotations,
    bookmarks,
    readingStates,
    flashcards,
    pdfAnnotations,
  ] = await Promise.all([
    getAllEntities<SemesterItem>('semesters', false),
    getAllEntities<Subject>('subjects', false),
    getAllEntities<DocumentMeta>('documents', false),
    getAllEntities<Annotation>('annotations', false),
    getAllEntities<Bookmark>('bookmarks', false),
    getAllEntities<ReadingState>('reading_states', false),
    getAllEntities<Flashcard>('flashcards', false),
    readAllPdfAnnotationEntries(),
  ]);

  const [pdfs, media, pinMedia] = await Promise.all([
    gatherPdfsForDocs(documents),
    readWorkspaceMediaByIds(null),
    readPinMediaByIds(null),
  ]);

  const dateStamp = new Date().toISOString().slice(0, 10);
  const { bytes, manifest } = await createSmaxArchiveUint8Array({
    scope: 'library',
    title: `المكتبة_${dateStamp}`,
    data: {
      semesters,
      subjects,
      documents,
      annotations,
      bookmarks,
      readingStates,
      flashcards,
      pdfAnnotations,
    },
    pdfs,
    media,
    pinMedia,
  });

  return {
    blob: new Blob([bytes.buffer as ArrayBuffer], { type: 'application/octet-stream' }),
    filename: `smax_library_${dateStamp}.smax`,
    manifest,
  };
}

/**
 * 5. Export full app data (library + PDFs + stickers/media/strokes + plans + tasks +
 *    exams + sessions + translation memory/history + optional offline packs) as `.smax`.
 */
export async function exportFullAppSmaxPackage(
  options?: { includePacks?: boolean },
  onProgress?: (labelAr: string, labelEn: string) => void
): Promise<SmaxExportResult> {
  onProgress?.('جاري تجهيز جميع بيانات التطبيق...', 'Preparing full app data...');
  const [
    semesters,
    studyPlans,
    lectures,
    subjects,
    documents,
    tasks,
    exams,
    sessions,
    flashcards,
    aiConversations,
    readingStates,
    annotations,
    bookmarks,
    plannerMeta,
    plannerData,
    pdfAnnotations,
  ] = await Promise.all([
    getAllEntities<SemesterItem>('semesters', false),
    getAllEntities<StudyPlanItem>('study_plans', false),
    getAllEntities<LectureItem>('lectures', false),
    getAllEntities<Subject>('subjects', false),
    getAllEntities<DocumentMeta>('documents', false),
    getAllEntities<TaskItem>('tasks', false),
    getAllEntities<ExamItem>('exams', false),
    getAllEntities<StudySession>('sessions', false),
    getAllEntities<Flashcard>('flashcards', false),
    getAllEntities<AiConversation>('ai_conversations', false),
    getAllEntities<ReadingState>('reading_states', false),
    getAllEntities<Annotation>('annotations', false),
    getAllEntities<Bookmark>('bookmarks', false),
    getKvValue<Partial<PlannerMetaRecord>>(PLANNER_META_KV_KEY),
    readPlannerDataForBackup(),
    readAllPdfAnnotationEntries(),
  ]);

  const [pdfs, media, pinMedia] = await Promise.all([
    gatherPdfsForDocs(documents),
    readWorkspaceMediaByIds(null),
    readPinMediaByIds(null),
  ]);

  const translationData = readTranslationLocalData();
  const packBundle = options?.includePacks
    ? await gatherOfflineTranslationPacks(onProgress)
    : { packs: [], neuralPackIds: [] as string[] };

  const dateStamp = new Date().toISOString().slice(0, 10);
  const { bytes, manifest } = await createSmaxArchiveUint8Array({
    scope: 'full',
    title: `smax_full_${dateStamp}`,
    data: {
      semesters,
      studyPlans,
      lectures,
      subjects,
      documents,
      tasks,
      exams,
      sessions,
      flashcards,
      aiConversations,
      readingStates,
      annotations,
      bookmarks,
      plannerMeta,
      plannerData,
      pdfAnnotations,
      settings: loadSettings(),
      translationData,
    },
    pdfs,
    media,
    pinMedia,
    packs: packBundle.packs,
    neuralPackIds: packBundle.neuralPackIds,
  });

  return {
    blob: new Blob([bytes.buffer as ArrayBuffer], { type: 'application/octet-stream' }),
    filename: `smax_full_${dateStamp}.smax`,
    manifest,
  };
}

/**
 * Universally inspects `.smax` packages, `.smaxbackup.zip`, or legacy `.json` backup files.
 */
export async function inspectSmaxOrBackupFile(file: File): Promise<InspectedSmaxOrBackup> {
  const lower = file.name.toLowerCase();

  // Try parsing as `.smax` (or any ZIP containing `manifest.json` with `smax-package-v1`)
  if (
    lower.endsWith('.smax') ||
    lower.endsWith('.zip') ||
    file.type === 'application/zip' ||
    file.type === 'application/x-zip-compressed' ||
    file.type === 'application/octet-stream'
  ) {
    try {
      const parsed = await parseSmaxArchive(file);
      return {
        kind: 'smax',
        fileName: file.name,
        smax: parsed,
      };
    } catch {
      // Check if it's a `.smaxbackup.zip` or legacy `subject.json` zip
      if (lower.endsWith('.zip') || lower.endsWith('.smax')) {
        try {
          const zip = await JSZip.loadAsync(file);
          if (zip.file('backup.json')) {
            const backup = await inspectBackupFile(file);
            return { kind: 'legacy_backup', fileName: file.name, backup };
          }
        } catch {
          // fall through to throw clear error below
        }
      }
    }
  }

  // Fallback to classic `.json` backup inspector
  const backup = await inspectBackupFile(file);
  return { kind: 'legacy_backup', fileName: file.name, backup };
}

async function mergeEntityStore(
  db: IDBDatabase,
  storeName: EntityStoreName,
  incoming: Array<MergeableEntity> | undefined
): Promise<{ added: number; updated: number }> {
  if (!Array.isArray(incoming) || incoming.length === 0) return { added: 0, updated: 0 };
  const readTx = db.transaction(storeName, 'readonly');
  const existing = (await txPromise(readTx.objectStore(storeName).getAll())) as MergeableEntity[];
  const { merged, added, updated } = mergeRecordsById(
    Array.isArray(existing) ? existing : [],
    incoming
  );
  const writeTx = db.transaction(storeName, 'readwrite');
  const store = writeTx.objectStore(storeName);
  for (const row of merged) {
    if (row && typeof row.id === 'string') {
      store.put(row);
    }
  }
  await waitTx(writeTx);
  return { added, updated };
}

/**
 * 100% Non-Destructive MERGE importer for `.smax` packages.
 * - Never deletes any existing library PDFs, subjects, plans, lectures, tasks, or stickers!
 * - Deduplicates identical PDFs across devices by `contentHash` and merges stickers/drawings
 *   from both devices onto the same PDF!
 * - Mirrors binary files to native Android/iOS `Directory.Data`.
 */
export async function importSmaxPackageMerge(
  pkg: ParsedSmaxPackage,
  options?: {
    includeSettings?: boolean;
    includePacks?: boolean;
    onProgress?: (labelAr: string, labelEn: string) => void;
  }
): Promise<SmaxMergeImportResult> {
  const { manifest, data, zip } = pkg;
  const db = await openLocalDb();

  options?.onProgress?.('جاري دمج البيانات دون حذف السابق...', 'Merging data safely...');

  // 1. Read existing documents to detect cross-device duplicate PDFs by contentHash
  const existingDocs = await getAllEntities<DocumentMeta>('documents', true);
  const existingDocByHash = new Map<string, DocumentMeta>();
  for (const doc of existingDocs) {
    if (doc?.contentHash && !doc.deletedAt && !existingDocByHash.has(doc.contentHash)) {
      existingDocByHash.set(doc.contentHash, doc);
    }
  }

  // Build documentId remapping when importing a PDF that already exists on this phone
  const docIdRemap = new Map<string, string>();
  const incomingDocs = Array.isArray(data.documents) ? data.documents : [];
  const docsToMerge: DocumentMeta[] = [];
  let docsMerged = 0;

  for (const inc of incomingDocs) {
    if (!inc?.id) continue;
    const match = inc.contentHash ? existingDocByHash.get(inc.contentHash) : undefined;
    if (match && match.id !== inc.id) {
      docIdRemap.set(inc.id, match.id);
      docsMerged += 1;
      continue;
    }
    docsToMerge.push(inc);
  }

  const remapDocId = (id: string | null | undefined): string => {
    if (!id) return '';
    return docIdRemap.get(id) ?? id;
  };

  // Remap dependent document records so stickers/bookmarks/notes attach cleanly to the existing PDF
  const remappedAnnotations = (data.annotations ?? []).map((a) => ({
    ...a,
    documentId: remapDocId(a.documentId),
  }));
  const remappedBookmarks = (data.bookmarks ?? []).map((b) => ({
    ...b,
    documentId: remapDocId(b.documentId),
  }));
  const remappedReadingStates = (data.readingStates ?? []).map((r) => ({
    ...r,
    documentId: remapDocId(r.documentId),
  }));
  const remappedFlashcards = (data.flashcards ?? []).map((c) =>
    c.documentId ? { ...c, documentId: remapDocId(c.documentId) } : c
  );

  // 2. Non-destructively merge every entity store
  const [
    ,
    plansRes,
    lecturesRes,
    subjectsRes,
    docsRes,
    tasksRes,
    examsRes,
    ,
    cardsRes,
    ,
    ,
    annsRes,
    bmsRes,
  ] = await Promise.all([
    mergeEntityStore(db, 'semesters', data.semesters),
    mergeEntityStore(db, 'study_plans', data.studyPlans),
    mergeEntityStore(db, 'lectures', data.lectures),
    mergeEntityStore(db, 'subjects', data.subjects),
    mergeEntityStore(db, 'documents', docsToMerge),
    mergeEntityStore(db, 'tasks', data.tasks),
    mergeEntityStore(db, 'exams', data.exams),
    mergeEntityStore(db, 'sessions', data.sessions),
    mergeEntityStore(db, 'flashcards', remappedFlashcards),
    mergeEntityStore(db, 'ai_conversations', data.aiConversations),
    mergeEntityStore(db, 'reading_states', remappedReadingStates),
    mergeEntityStore(db, 'annotations', remappedAnnotations),
    mergeEntityStore(db, 'bookmarks', remappedBookmarks),
  ]);

  // 3. Merge PDF binary files (only write if not already present or missing bytes)
  let pdfsAdded = 0;
  for (let i = 0; i < (manifest.pdfEntries ?? []).length; i += 1) {
    const entry = manifest.pdfEntries[i];
    const zipFile = zip.file(entry.fileName);
    if (!zipFile || !entry.contentHash) continue;
    options?.onProgress?.(
      `جاري حفظ ملفات PDF (${i + 1}/${manifest.pdfEntries.length})...`,
      `Saving PDF files (${i + 1}/${manifest.pdfEntries.length})...`
    );
    const existingBytes = await getPdfBytes(entry.contentHash).catch(() => null);
    if (existingBytes && existingBytes.byteLength > 0) continue;
    const buf = await zipFile.async('arraybuffer');
    if (buf.byteLength > 0) {
      await savePdfBytes(entry.contentHash, buf);
      pdfsAdded += 1;
    }
  }

  // 4. Merge workspace media blobs
  let mediaAdded = 0;
  for (const entry of manifest.mediaEntries ?? []) {
    const zipFile = zip.file(entry.fileName);
    if (!zipFile || !entry.mediaId) continue;
    const buf = await zipFile.async('arraybuffer');
    if (buf.byteLength === 0) continue;
    await saveMediaBlob(entry.mediaId, entry.mimeType || 'application/octet-stream', buf, {
      durationSec: entry.durationSec,
      width: entry.width,
      height: entry.height,
    });
    mediaAdded += 1;
  }

  // 5. Merge PdfReader interactive pins, strokes, and sticker media blobs
  let pinsAdded = 0;
  let strokesAdded = 0;
  const hasPdfAnn = Array.isArray(data.pdfAnnotations) && data.pdfAnnotations.length > 0;
  const hasPinMedia = Array.isArray(manifest.pinMediaEntries) && manifest.pinMediaEntries.length > 0;

  if (hasPdfAnn || hasPinMedia) {
    const pdfAnnDb = await openPdfAnnotationsDbSafe();
    try {
      if (hasPdfAnn) {
        for (const entry of data.pdfAnnotations ?? []) {
          if (!entry?.docId) continue;
          const targetDocId = remapDocId(entry.docId);

          const readTx = pdfAnnDb.transaction(PDF_ANNOTATIONS_STORE, 'readonly');
          const prev = (await txPromise(
            readTx.objectStore(PDF_ANNOTATIONS_STORE).get(targetDocId)
          )) as MergeableDocAnnotations | undefined;

          const { merged, pinsAdded: pAdd, strokesAdded: sAdd } =
            mergeDocAnnotationsNonDestructive(prev, {
              pins: Array.isArray(entry.pins) ? (entry.pins as Array<{ id?: string }>) : [],
              strokes:
                entry.strokes && typeof entry.strokes === 'object' ? entry.strokes : {},
            });

          const writeTx = pdfAnnDb.transaction(PDF_ANNOTATIONS_STORE, 'readwrite');
          writeTx.objectStore(PDF_ANNOTATIONS_STORE).put(merged, targetDocId);
          await waitTx(writeTx);

          if (isNativeFsAvailable()) {
            const numericStrokes: Record<number, unknown[]> = {};
            for (const [k, v] of Object.entries(merged.strokes)) {
              numericStrokes[Number(k)] = v;
            }
            await nativeSaveDocStrokes(targetDocId, numericStrokes).catch(() => false);
          }

          pinsAdded += pAdd;
          strokesAdded += sAdd;
        }
      }

      if (hasPinMedia) {
        // Decompress all ZIP entries BEFORE opening the IDB transaction so it never auto-commits
        const extractedPinMedia: Array<{
          pm: (typeof manifest.pinMediaEntries)[number];
          buf: ArrayBuffer;
          mime: string;
        }> = [];
        for (const pm of manifest.pinMediaEntries) {
          const zipFile = zip.file(pm.fileName);
          if (!zipFile || !pm.id) continue;
          const buf = await zipFile.async('arraybuffer');
          if (buf.byteLength === 0) continue;
          extractedPinMedia.push({
            pm,
            buf,
            mime: pm.mimeType || 'application/octet-stream',
          });
        }

        if (extractedPinMedia.length > 0) {
          const writeTx = pdfAnnDb.transaction(PDF_PIN_MEDIA_STORE, 'readwrite');
          const store = writeTx.objectStore(PDF_PIN_MEDIA_STORE);
          for (const { pm, buf, mime } of extractedPinMedia) {
            const blob = new Blob([buf], { type: mime });
            store.put(
              {
                id: pm.id,
                blob,
                mimeType: mime,
                fileName: pm.origFileName,
                sizeBytes: pm.sizeBytes ?? buf.byteLength,
                durationSec: pm.durationSec,
                width: pm.width,
                height: pm.height,
                createdAt: pm.createdAt ?? Date.now(),
              },
              pm.id
            );
            mediaAdded += 1;
          }
          await waitTx(writeTx);

          if (isNativeFsAvailable()) {
            await Promise.all(
              extractedPinMedia.map(({ pm, buf, mime }) =>
                nativeSavePinMediaBlob(
                  {
                    mediaId: pm.id,
                    mimeType: mime,
                    fileName: pm.origFileName,
                    sizeBytes: pm.sizeBytes ?? buf.byteLength,
                    durationSec: pm.durationSec,
                    width: pm.width,
                    height: pm.height,
                  },
                  buf
                ).catch(() => false)
              )
            );
          }
        }
      }
    } finally {
      pdfAnnDb.close();
    }
  }

  // 6. Merge planner UI metadata (themes, custom backgrounds, event subject labels)
  if (data.plannerMeta && typeof data.plannerMeta === 'object') {
    const existingMeta = await getKvValue<Partial<PlannerMetaRecord>>(PLANNER_META_KV_KEY);
    const mergedMeta = mergePlannerMetaNonDestructive(
      existingMeta as MergeablePlannerMeta | undefined,
      data.plannerMeta as Partial<MergeablePlannerMeta>
    );
    await setKvValue(PLANNER_META_KV_KEY, mergedMeta);
  }

  // 7. Merge legacy plannerData (plans, lectures, events) non-destructively
  if (data.plannerData && typeof data.plannerData === 'object') {
    await writePlannerDataFromBackup(data.plannerData);
  }

  // 8. Merge translation memory/history non-destructively
  if (data.translationData) {
    writeTranslationLocalData(data.translationData);
  }

  // 9. Optional settings merge (only for full backups when explicitly requested)
  if (options?.includeSettings && data.settings && typeof data.settings === 'object') {
    const current = loadSettings();
    saveSettings({ ...current, ...data.settings });
  }

  // 10. Optional offline translation packs merge
  let packEntriesRestored = 0;
  if (
    options?.includePacks !== false &&
    Array.isArray(manifest.packEntries) &&
    manifest.packEntries.length > 0
  ) {
    for (let i = 0; i < manifest.packEntries.length; i += 1) {
      const entry = manifest.packEntries[i];
      const zipFile = zip.file(entry.fileName);
      if (!zipFile || !entry.url) continue;
      options?.onProgress?.(
        `جاري استعادة حزم الترجمة (${i + 1}/${manifest.packEntries.length})...`,
        `Restoring offline translation packs (${i + 1}/${manifest.packEntries.length})...`
      );
      const buf = await zipFile.async('arraybuffer');
      const ok = await saveVaultAsset(entry.url, entry.contentType || 'application/octet-stream', buf);
      if (ok) packEntriesRestored += 1;
    }
    if (Array.isArray(manifest.neuralPackIds) && manifest.neuralPackIds.length > 0) {
      try {
        const existingRaw = localStorage.getItem(NEURAL_PACKS_STORAGE_KEY);
        const existingIds = existingRaw ? (JSON.parse(existingRaw) as string[]) : [];
        const mergedIds = mergeStringArrayUnique(
          Array.isArray(existingIds) ? existingIds : [],
          manifest.neuralPackIds
        );
        localStorage.setItem(NEURAL_PACKS_STORAGE_KEY, JSON.stringify(mergedIds));
      } catch {
        // ignore storage quota errors
      }
    }
    await getInstalledNeuralPacks().catch(() => null);
  }

  // 11. Flush durable native workspace mirror & refresh all mounted screens
  await flushNativeWorkspaceMirror();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('smax-data-updated'));
  }

  return {
    scope: manifest.scope,
    title: manifest.title,
    subjectsAdded: subjectsRes.added,
    docsAdded: docsRes.added,
    docsMerged,
    pdfsAdded,
    pinsAdded,
    strokesAdded,
    mediaAdded,
    annotationsAdded: annsRes.added,
    bookmarksAdded: bmsRes.added,
    plansAdded: plansRes.added,
    lecturesAdded: lecturesRes.added,
    tasksAdded: tasksRes.added,
    examsAdded: examsRes.added,
    flashcardsAdded: cardsRes.added,
    packEntriesRestored,
  };
}

/**
 * Convenience helper to import any `.smax`, `.smaxbackup.zip`, or `.json` file
 * via non-destructive MERGE.
 */
export async function importAnyFileMerge(
  file: File,
  onProgress?: (labelAr: string, labelEn: string) => void
): Promise<SmaxMergeImportResult> {
  const inspected = await inspectSmaxOrBackupFile(file);
  if (inspected.kind === 'smax' && inspected.smax) {
    return importSmaxPackageMerge(inspected.smax, { onProgress });
  }
  if (inspected.backup) {
    const res = await restoreBackupFile(
      inspected.backup,
      {
        workspace: true,
        planner: true,
        pdfFiles: true,
        translationData: true,
        translationPacks: inspected.backup.manifest.categories.translationPacks.present,
      },
      onProgress
    );
    await flushNativeWorkspaceMirror();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('smax-data-updated'));
    }
    return {
      scope: 'legacy_backup',
      title: file.name,
      subjectsAdded: 0,
      docsAdded: res.pdfCount,
      docsMerged: 0,
      pdfsAdded: res.pdfCount,
      pinsAdded: res.pinsCount,
      strokesAdded: 0,
      mediaAdded: res.mediaCount,
      annotationsAdded: 0,
      bookmarksAdded: 0,
      plansAdded: res.plannerCount,
      lecturesAdded: 0,
      tasksAdded: 0,
      examsAdded: 0,
      flashcardsAdded: 0,
      packEntriesRestored: res.packEntriesRestored,
    };
  }
  throw new Error('صيغة الملف غير مدعومة.');
}

export function formatSmaxImportSummary(
  res: SmaxMergeImportResult,
  language: 'ar' | 'en'
): string {
  const parts: string[] = [];
  if (language === 'ar') {
    if (res.plansAdded > 0) parts.push(`${res.plansAdded} خطة`);
    if (res.lecturesAdded > 0) parts.push(`${res.lecturesAdded} محاضرة`);
    if (res.subjectsAdded > 0) parts.push(`${res.subjectsAdded} مادة`);
    if (res.docsAdded > 0) parts.push(`${res.docsAdded} ملف PDF`);
    if (res.docsMerged > 0) parts.push(`دمج ${res.docsMerged} ملف موجود`);
    if (res.pinsAdded > 0) parts.push(`${res.pinsAdded} ملصق`);
    if (res.strokesAdded > 0) parts.push(`${res.strokesAdded} رسم`);
    if (res.mediaAdded > 0) parts.push(`${res.mediaAdded} وسائط`);
    if (res.flashcardsAdded > 0) parts.push(`${res.flashcardsAdded} بطاقة`);
    if (res.packEntriesRestored > 0) parts.push(`${res.packEntriesRestored} ملف ترجمة`);
    return parts.length > 0
      ? `تم الدمج بنجاح دون حذف أي بيانات (${parts.join(' · ')})`
      : 'تم الدمج بنجاح (جميع العناصر موجودة مسبقاً دون حذف أي بيانات)';
  }
  if (res.plansAdded > 0) parts.push(`${res.plansAdded} plans`);
  if (res.lecturesAdded > 0) parts.push(`${res.lecturesAdded} lectures`);
  if (res.subjectsAdded > 0) parts.push(`${res.subjectsAdded} subjects`);
  if (res.docsAdded > 0) parts.push(`${res.docsAdded} PDFs`);
  if (res.docsMerged > 0) parts.push(`${res.docsMerged} merged PDFs`);
  if (res.pinsAdded > 0) parts.push(`${res.pinsAdded} stickers`);
  if (res.strokesAdded > 0) parts.push(`${res.strokesAdded} strokes`);
  if (res.mediaAdded > 0) parts.push(`${res.mediaAdded} media`);
  if (res.flashcardsAdded > 0) parts.push(`${res.flashcardsAdded} cards`);
  if (res.packEntriesRestored > 0) parts.push(`${res.packEntriesRestored} pack files`);
  return parts.length > 0
    ? `Merged safely without deleting existing data (${parts.join(' · ')})`
    : 'Merged safely (all items already present, nothing deleted)';
}
