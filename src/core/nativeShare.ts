import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { arrayBufferToBase64Chunked } from './nativeFileVault.ts';

export type ShareSaveMethod = 'share' | 'documents' | 'download' | 'cancelled';

export interface ShareSaveResult {
  method: ShareSaveMethod;
  filename: string;
  savedPath?: string;
}

const SHARE_CACHE_DIR = 'share_exports';
const FALLBACK_DOCUMENTS_DIR = 'smax_exports';

function sanitizeShareFilename(filename: string): string {
  const trimmed = String(filename || 'smax_export.smax')
    .replace(/[<>:"/\\|?*\u0000-\u001F]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/^_+|_+$/g, '');
  return trimmed || 'smax_export.smax';
}

function isShareCancelledError(err: unknown): boolean {
  const name = err instanceof Error ? err.name : String((err as { name?: unknown })?.name ?? '');
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const combined = `${name} ${msg}`.toLowerCase();
  return (
    combined.includes('abort') ||
    combined.includes('cancel') ||
    combined.includes('dismissed')
  );
}

function isNativePlatform(): boolean {
  try {
    return typeof Capacitor !== 'undefined' && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function inferMimeType(filename: string, fallback: string): string {
  if (fallback && fallback !== 'application/octet-stream') return fallback;
  const lower = filename.toLowerCase();
  if (lower.endsWith('.smax')) return 'application/octet-stream';
  if (lower.endsWith('.zip')) return 'application/zip';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.json')) return 'application/json';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.txt')) return 'text/plain';
  return fallback || 'application/octet-stream';
}

async function ensureNativeDir(dir: string, directory: Directory): Promise<void> {
  try {
    await Filesystem.mkdir({ path: dir, directory, recursive: true });
  } catch {
    // Directory already exists
  }
}

function triggerWebBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Delay revoke slightly so mobile browsers finish initiating the save
  setTimeout(() => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }, 2500);
}

/**
 * Exports a Blob to the user's phone files / share sheet (WhatsApp, Telegram, Files, Drive, etc.).
 * - Android/iOS (Capacitor): writes to cache file, opens native Share sheet; falls back to
 *   permanent Documents/smax_exports/<filename> if Share is unavailable.
 * - Mobile/Desktop Web: tries Web Share API (`navigator.share({ files })`), falls back to `<a download>`.
 */
export async function shareOrSaveBlob(
  blob: Blob,
  filename: string,
  options?: {
    title?: string;
    text?: string;
    dialogTitle?: string;
  }
): Promise<ShareSaveResult> {
  const safeName = sanitizeShareFilename(filename);
  const mimeType = inferMimeType(safeName, blob.type);
  const title = options?.title || safeName;
  const text = options?.text;
  const dialogTitle = options?.dialogTitle || title;

  // 1. Native Android/iOS via @capacitor/filesystem + @capacitor/share
  if (isNativePlatform()) {
    const buffer = await blob.arrayBuffer();
    const base64 = arrayBufferToBase64Chunked(buffer);
    const cachePath = `${SHARE_CACHE_DIR}/${safeName}`;

    try {
      await ensureNativeDir(SHARE_CACHE_DIR, Directory.Cache);
      await Filesystem.writeFile({
        path: cachePath,
        data: base64,
        directory: Directory.Cache,
        recursive: true,
      });
      const uriRes = await Filesystem.getUri({
        path: cachePath,
        directory: Directory.Cache,
      });

      await Share.share({
        title,
        text,
        url: uriRes.uri,
        dialogTitle,
      });

      return { method: 'share', filename: safeName };
    } catch (err) {
      if (isShareCancelledError(err)) {
        return { method: 'cancelled', filename: safeName };
      }

      // Fallback: save permanently inside Documents/smax_exports/
      try {
        await ensureNativeDir(FALLBACK_DOCUMENTS_DIR, Directory.Documents);
        const docPath = `${FALLBACK_DOCUMENTS_DIR}/${safeName}`;
        await Filesystem.writeFile({
          path: docPath,
          data: base64,
          directory: Directory.Documents,
          recursive: true,
        });
        return {
          method: 'documents',
          filename: safeName,
          savedPath: `Documents/${docPath}`,
        };
      } catch {
        // Last resort web download attempt
        triggerWebBlobDownload(blob, safeName);
        return { method: 'download', filename: safeName };
      }
    }
  }

  // 2. Web / Mobile Browser: prefer native OS share sheet when file sharing is supported
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], safeName, { type: mimeType });
      const canShareFiles =
        typeof navigator.canShare !== 'function' || navigator.canShare({ files: [file] });
      if (canShareFiles) {
        await navigator.share({
          title,
          text,
          files: [file],
        });
        return { method: 'share', filename: safeName };
      }
    } catch (err) {
      if (isShareCancelledError(err)) {
        return { method: 'cancelled', filename: safeName };
      }
      // Fall through to standard browser download
    }
  }

  // 3. Desktop/fallback download
  triggerWebBlobDownload(blob, safeName);
  return { method: 'download', filename: safeName };
}

export function formatShareSaveFeedback(
  result: ShareSaveResult,
  language: 'ar' | 'en'
): string | null {
  if (result.method === 'cancelled') return null;
  if (language === 'ar') {
    if (result.method === 'share') return `تم فتح المشاركة للملف: ${result.filename}`;
    if (result.method === 'documents') {
      return `تم حفظ الملف في: ${result.savedPath || result.filename}`;
    }
    return `تم حفظ الملف: ${result.filename}`;
  }
  if (result.method === 'share') return `Shared: ${result.filename}`;
  if (result.method === 'documents') return `Saved to ${result.savedPath || result.filename}`;
  return `Saved: ${result.filename}`;
}
