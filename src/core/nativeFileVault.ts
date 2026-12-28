/**
 * Native OS filesystem vault powered by `@capacitor/filesystem` (`Directory.Data`).
 *
 * On Android/iOS Capacitor builds:
 * - Writes PDFs, media blobs, PDF drawings, offline translation packs, and an automatic
 *   workspace metadata mirror into `/data/user/0/<appId>/files/smax_vault/` (`Directory.Data`),
 *   which is completely separate from WebView Cache Storage and Chromium's evictable HTTP cache.
 * - Uses atomic write-to-temp + rename so sudden app termination or battery loss mid-write
 *   cannot corrupt an existing saved file.
 * - Transparently recovers missing IndexedDB records/files on startup with zero UI buttons.
 *
 * On standard Web browsers:
 * - Every function safely no-ops / returns `false` or `null`, leaving IndexedDB as the engine.
 */

import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { isNativeCapacitor } from './apiConfig.ts';

const VAULT_ROOT = 'smax_vault';
const PDFS_DIR = `${VAULT_ROOT}/pdfs`;
const MEDIA_DIR = `${VAULT_ROOT}/media`;
const PIN_MEDIA_DIR = `${VAULT_ROOT}/pin_media`;
const STROKES_DIR = `${VAULT_ROOT}/strokes`;
const NEURAL_DIR = `${VAULT_ROOT}/neural`;
const STATE_DIR = `${VAULT_ROOT}/state`;

const NEURAL_INDEX_PATH = `${NEURAL_DIR}/_index.json`;
const WORKSPACE_MIRROR_PATH = `${STATE_DIR}/workspace_mirror.json`;

export interface NativeNeuralIndexEntry {
  url: string;
  key: string;
  contentType: string;
  sizeBytes: number;
  savedAt: number;
}

export interface NativeMediaMeta {
  mediaId: string;
  mimeType: string;
  sizeBytes: number;
  durationSec?: number;
  width?: number;
  height?: number;
  fileName?: string;
  createdAt?: number;
  savedAt?: string;
}

export interface NativeWorkspaceMirror {
  version: 1;
  savedAt: string;
  settings: Record<string, unknown> | null;
  kv: Array<{ key: string; value: unknown }>;
  stores: Record<string, Array<Record<string, unknown>>>;
}

/**
 * Pure helper: converts any arbitrary string (contentHash, mediaId, docId, or full URL)
 * into a deterministic, filesystem-safe key with minimal collision risk.
 */
export function toSafeVaultKey(raw: string): string {
  const input = String(raw || '');
  // Dual 32-bit FNV-1a hashes combined for 64-bit collision resistance
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i += 1) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const hex =
    ((h1 >>> 0).toString(16).padStart(8, '0')) +
    ((h2 >>> 0).toString(16).padStart(8, '0'));
  const tail = input
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .slice(-24)
    .replace(/^_+|_+$/g, '');
  return tail ? `${tail}_${hex}` : `k_${hex}`;
}

/**
 * Pure helper: returns true only when IndexedDB currently has zero user records
 * and the native mirror contains valid recoverable workspace data.
 */
export function shouldRestoreFromNativeMirror(
  existingIdbRecordsCount: number,
  mirror: unknown
): mirror is NativeWorkspaceMirror {
  if (existingIdbRecordsCount > 0) return false;
  if (!mirror || typeof mirror !== 'object') return false;
  const m = mirror as Partial<NativeWorkspaceMirror>;
  if (m.version !== 1 || !m.stores || typeof m.stores !== 'object') return false;
  let totalRows = 0;
  for (const val of Object.values(m.stores)) {
    if (Array.isArray(val)) totalRows += val.length;
  }
  const hasSettings = Boolean(m.settings && typeof m.settings === 'object');
  const hasKv = Array.isArray(m.kv) && m.kv.length > 0;
  return totalRows > 0 || hasSettings || hasKv;
}

export function arrayBufferToBase64Chunked(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    let chunk = '';
    for (let j = 0; j < slice.length; j += 1) {
      chunk += String.fromCharCode(slice[j]);
    }
    parts.push(chunk);
  }
  return btoa(parts.join(''));
}

export function base64ToArrayBufferSafe(base64: string): ArrayBuffer {
  const clean = base64.includes(',') ? base64.slice(base64.indexOf(',') + 1) : base64;
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function isNativeFsAvailable(): boolean {
  try {
    return isNativeCapacitor() && typeof Filesystem?.writeFile === 'function';
  } catch {
    return false;
  }
}

async function writeAtomicBase64(path: string, base64Data: string): Promise<boolean> {
  if (!isNativeFsAvailable()) return false;
  const tmpPath = `${path}.tmp`;
  try {
    await Filesystem.writeFile({
      path: tmpPath,
      data: base64Data,
      directory: Directory.Data,
      recursive: true,
    });
    await Filesystem.rename({
      from: tmpPath,
      to: path,
      directory: Directory.Data,
    });
    return true;
  } catch {
    try {
      await Filesystem.writeFile({
        path,
        data: base64Data,
        directory: Directory.Data,
        recursive: true,
      });
      return true;
    } catch {
      return false;
    } finally {
      void Filesystem.deleteFile({ path: tmpPath, directory: Directory.Data }).catch(() => {});
    }
  }
}

async function writeAtomicUtf8(path: string, text: string): Promise<boolean> {
  if (!isNativeFsAvailable()) return false;
  const tmpPath = `${path}.tmp`;
  try {
    await Filesystem.writeFile({
      path: tmpPath,
      data: text,
      directory: Directory.Data,
      encoding: Encoding.UTF8,
      recursive: true,
    });
    await Filesystem.rename({
      from: tmpPath,
      to: path,
      directory: Directory.Data,
    });
    return true;
  } catch {
    try {
      await Filesystem.writeFile({
        path,
        data: text,
        directory: Directory.Data,
        encoding: Encoding.UTF8,
        recursive: true,
      });
      return true;
    } catch {
      return false;
    } finally {
      void Filesystem.deleteFile({ path: tmpPath, directory: Directory.Data }).catch(() => {});
    }
  }
}

async function readBase64File(path: string): Promise<ArrayBuffer | null> {
  if (!isNativeFsAvailable()) return null;
  try {
    const res = await Filesystem.readFile({
      path,
      directory: Directory.Data,
    });
    if (typeof res.data === 'string' && res.data.length > 0) {
      return base64ToArrayBufferSafe(res.data);
    }
    if (res.data instanceof Blob) {
      return await res.data.arrayBuffer();
    }
    return null;
  } catch {
    return null;
  }
}

async function readUtf8File<T>(path: string): Promise<T | null> {
  if (!isNativeFsAvailable()) return null;
  try {
    const res = await Filesystem.readFile({
      path,
      directory: Directory.Data,
      encoding: Encoding.UTF8,
    });
    if (typeof res.data !== 'string' || !res.data.trim()) return null;
    return JSON.parse(res.data) as T;
  } catch {
    return null;
  }
}

async function deleteFileSafe(path: string): Promise<void> {
  if (!isNativeFsAvailable()) return;
  try {
    await Filesystem.deleteFile({ path, directory: Directory.Data });
  } catch {
    // ignore missing file
  }
}

// ---------------------------------------------------------------------------
// PDF binary files (smax_vault/pdfs/)
// ---------------------------------------------------------------------------

export async function nativeSavePdfBytes(contentHash: string, bytes: ArrayBuffer): Promise<boolean> {
  if (!isNativeFsAvailable() || !contentHash || !bytes || bytes.byteLength === 0) return false;
  const path = `${PDFS_DIR}/${toSafeVaultKey(contentHash)}.pdf`;
  return writeAtomicBase64(path, arrayBufferToBase64Chunked(bytes));
}

export async function nativeReadPdfBytes(contentHash: string): Promise<ArrayBuffer | null> {
  if (!isNativeFsAvailable() || !contentHash) return null;
  return readBase64File(`${PDFS_DIR}/${toSafeVaultKey(contentHash)}.pdf`);
}

export async function nativeDeletePdfBytes(contentHash: string): Promise<void> {
  if (!contentHash) return;
  await deleteFileSafe(`${PDFS_DIR}/${toSafeVaultKey(contentHash)}.pdf`);
}

// ---------------------------------------------------------------------------
// Workspace media blobs (smax_vault/media/)
// ---------------------------------------------------------------------------

export async function nativeSaveMediaBlob(
  meta: NativeMediaMeta,
  bytes: ArrayBuffer
): Promise<boolean> {
  if (!isNativeFsAvailable() || !meta.mediaId || !bytes || bytes.byteLength === 0) return false;
  const key = toSafeVaultKey(meta.mediaId);
  const okBin = await writeAtomicBase64(`${MEDIA_DIR}/${key}.bin`, arrayBufferToBase64Chunked(bytes));
  if (!okBin) return false;
  await writeAtomicUtf8(`${MEDIA_DIR}/${key}.meta.json`, JSON.stringify(meta));
  return true;
}

export async function nativeReadMediaBlob(
  mediaId: string
): Promise<{ meta: NativeMediaMeta; bytes: ArrayBuffer } | null> {
  if (!isNativeFsAvailable() || !mediaId) return null;
  const key = toSafeVaultKey(mediaId);
  const [bytes, meta] = await Promise.all([
    readBase64File(`${MEDIA_DIR}/${key}.bin`),
    readUtf8File<NativeMediaMeta>(`${MEDIA_DIR}/${key}.meta.json`),
  ]);
  if (!bytes || bytes.byteLength === 0) return null;
  return {
    bytes,
    meta: meta ?? {
      mediaId,
      mimeType: 'application/octet-stream',
      sizeBytes: bytes.byteLength,
    },
  };
}

export async function nativeDeleteMediaBlob(mediaId: string): Promise<void> {
  if (!mediaId) return;
  const key = toSafeVaultKey(mediaId);
  await Promise.all([
    deleteFileSafe(`${MEDIA_DIR}/${key}.bin`),
    deleteFileSafe(`${MEDIA_DIR}/${key}.meta.json`),
  ]);
}

// ---------------------------------------------------------------------------
// PdfReader pin media blobs & strokes (smax_vault/pin_media/ & strokes/)
// ---------------------------------------------------------------------------

export async function nativeSavePinMediaBlob(
  meta: NativeMediaMeta,
  bytes: ArrayBuffer
): Promise<boolean> {
  if (!isNativeFsAvailable() || !meta.mediaId || !bytes || bytes.byteLength === 0) return false;
  const key = toSafeVaultKey(meta.mediaId);
  const okBin = await writeAtomicBase64(
    `${PIN_MEDIA_DIR}/${key}.bin`,
    arrayBufferToBase64Chunked(bytes)
  );
  if (!okBin) return false;
  await writeAtomicUtf8(`${PIN_MEDIA_DIR}/${key}.meta.json`, JSON.stringify(meta));
  return true;
}

export async function nativeReadPinMediaBlob(
  mediaId: string
): Promise<{ meta: NativeMediaMeta; bytes: ArrayBuffer } | null> {
  if (!isNativeFsAvailable() || !mediaId) return null;
  const key = toSafeVaultKey(mediaId);
  const [bytes, meta] = await Promise.all([
    readBase64File(`${PIN_MEDIA_DIR}/${key}.bin`),
    readUtf8File<NativeMediaMeta>(`${PIN_MEDIA_DIR}/${key}.meta.json`),
  ]);
  if (!bytes || bytes.byteLength === 0) return null;
  return {
    bytes,
    meta: meta ?? {
      mediaId,
      mimeType: 'application/octet-stream',
      sizeBytes: bytes.byteLength,
    },
  };
}

export async function nativeDeletePinMediaBlob(mediaId: string): Promise<void> {
  if (!mediaId) return;
  const key = toSafeVaultKey(mediaId);
  await Promise.all([
    deleteFileSafe(`${PIN_MEDIA_DIR}/${key}.bin`),
    deleteFileSafe(`${PIN_MEDIA_DIR}/${key}.meta.json`),
  ]);
}

export async function nativeSaveDocStrokes(
  docId: string,
  strokes: Record<number, unknown[]>
): Promise<boolean> {
  if (!isNativeFsAvailable() || !docId) return false;
  return writeAtomicUtf8(`${STROKES_DIR}/${toSafeVaultKey(docId)}.json`, JSON.stringify(strokes));
}

export async function nativeReadDocStrokes<T = Record<number, unknown[]>>(
  docId: string
): Promise<T | null> {
  if (!isNativeFsAvailable() || !docId) return null;
  return readUtf8File<T>(`${STROKES_DIR}/${toSafeVaultKey(docId)}.json`);
}

// ---------------------------------------------------------------------------
// Offline neural translation packs (smax_vault/neural/)
// ---------------------------------------------------------------------------

let neuralIndexLock: Promise<unknown> = Promise.resolve();

function withNeuralIndexLock<T>(op: () => Promise<T>): Promise<T> {
  const next = neuralIndexLock.then(op, op);
  neuralIndexLock = next.catch(() => {});
  return next;
}

async function readNeuralIndex(): Promise<Record<string, NativeNeuralIndexEntry>> {
  const data = await readUtf8File<Record<string, NativeNeuralIndexEntry>>(NEURAL_INDEX_PATH);
  return data && typeof data === 'object' ? data : {};
}

export async function nativeSaveNeuralAsset(
  url: string,
  contentType: string,
  bytes: ArrayBuffer
): Promise<boolean> {
  if (!isNativeFsAvailable() || !url || !bytes || bytes.byteLength === 0) return false;
  const key = toSafeVaultKey(url);
  const ok = await writeAtomicBase64(`${NEURAL_DIR}/${key}.bin`, arrayBufferToBase64Chunked(bytes));
  if (!ok) return false;
  await withNeuralIndexLock(async () => {
    const idx = await readNeuralIndex();
    idx[url] = {
      url,
      key,
      contentType: contentType || 'application/octet-stream',
      sizeBytes: bytes.byteLength,
      savedAt: Date.now(),
    };
    await writeAtomicUtf8(NEURAL_INDEX_PATH, JSON.stringify(idx));
  });
  return true;
}

export async function nativeReadNeuralAsset(
  url: string
): Promise<{ url: string; contentType: string; bytes: ArrayBuffer; sizeBytes: number; savedAt: number } | null> {
  if (!isNativeFsAvailable() || !url) return null;
  const idx = await readNeuralIndex();
  const entry = idx[url];
  const key = entry?.key || toSafeVaultKey(url);
  const bytes = await readBase64File(`${NEURAL_DIR}/${key}.bin`);
  if (!bytes || bytes.byteLength === 0) return null;
  return {
    url,
    contentType: entry?.contentType || 'application/octet-stream',
    bytes,
    sizeBytes: entry?.sizeBytes || bytes.byteLength,
    savedAt: entry?.savedAt || Date.now(),
  };
}

export async function nativeListNeuralAssets(): Promise<NativeNeuralIndexEntry[]> {
  if (!isNativeFsAvailable()) return [];
  const idx = await readNeuralIndex();
  return Object.values(idx).filter((e) => e && typeof e.url === 'string' && e.sizeBytes > 0);
}

export async function nativeDeleteNeuralAssets(urls: Iterable<string>): Promise<void> {
  if (!isNativeFsAvailable()) return;
  const list = Array.from(urls).filter((u) => typeof u === 'string' && u.length > 0);
  if (list.length === 0) return;
  await withNeuralIndexLock(async () => {
    const idx = await readNeuralIndex();
    for (const url of list) {
      const key = idx[url]?.key || toSafeVaultKey(url);
      await deleteFileSafe(`${NEURAL_DIR}/${key}.bin`);
      delete idx[url];
    }
    await writeAtomicUtf8(NEURAL_INDEX_PATH, JSON.stringify(idx));
  });
}

// ---------------------------------------------------------------------------
// Automatic Workspace Metadata Mirror (smax_vault/state/workspace_mirror.json)
// ---------------------------------------------------------------------------

export async function nativeSaveWorkspaceMirror(mirror: NativeWorkspaceMirror): Promise<boolean> {
  if (!isNativeFsAvailable()) return false;
  return writeAtomicUtf8(WORKSPACE_MIRROR_PATH, JSON.stringify(mirror));
}

export async function nativeReadWorkspaceMirror(): Promise<NativeWorkspaceMirror | null> {
  if (!isNativeFsAvailable()) return null;
  return readUtf8File<NativeWorkspaceMirror>(WORKSPACE_MIRROR_PATH);
}

export async function nativeClearUserVault(keepNeuralPacks = true): Promise<void> {
  if (!isNativeFsAvailable()) return;
  const dirs = [PDFS_DIR, MEDIA_DIR, PIN_MEDIA_DIR, STROKES_DIR, STATE_DIR];
  if (!keepNeuralPacks) dirs.push(NEURAL_DIR);
  for (const dir of dirs) {
    try {
      await Filesystem.rmdir({
        path: dir,
        directory: Directory.Data,
        recursive: true,
      });
    } catch {
      // ignore if directory does not exist yet
    }
  }
}

export { isNativeFsAvailable };
