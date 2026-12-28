/**
 * Incoming `.smax` file open & share target bridge.
 *
 * Supports three delivery channels (all routed through 100% non-destructive MERGE):
 * 1. PWA File Handling API (`window.launchQueue.setConsumer`) when installed via Chromium.
 * 2. PWA Web Share Target (`public/sw.js` intercepts `POST /share-target`, stores in Cache Storage
 *    `smax-incoming-share-v1`, then redirects to `/?open=smax`).
 * 3. Native Android Capacitor bridge (`window.__SMAX_HANDLE_INCOMING_FILE__` / `smax-incoming-file`
 *    CustomEvent) called from `MainActivity.java` for `ACTION_VIEW` and `ACTION_SEND` intents.
 */

import type { SmaxMergeImportResult } from './smaxPackage.ts';

export const INCOMING_SHARE_CACHE = 'smax-incoming-share-v1';
export const INCOMING_SHARE_ENTRY_KEY = '/__smax_pending_share__';
export const INCOMING_FILE_EVENT = 'smax-incoming-file';

export interface IncomingFilePayload {
  fileName: string;
  mimeType?: string;
  base64Data: string;
}

export type IncomingDestinationTab = 'library' | 'tasks';

/** Pure helper: determines whether a filename or MIME type represents a `.smax` or supported package. */
export function isSmaxOrSupportedPackageFile(fileName: string, mimeType = ''): boolean {
  const lowerName = (fileName || '').trim().toLowerCase();
  const lowerMime = (mimeType || '').trim().toLowerCase();
  if (lowerName.endsWith('.smax') || lowerName.endsWith('.smaxbackup.zip') || lowerName.endsWith('.zip')) {
    return true;
  }
  if (lowerName.endsWith('.json') && lowerName.includes('smax')) {
    return true;
  }
  if (lowerMime === 'application/x-smax' || lowerMime === 'application/vnd.smax.package') {
    return true;
  }
  return false;
}

/** Pure helper: picks the destination tab after merging an incoming package. */
export function resolveTargetTabForImportScope(
  scope: SmaxMergeImportResult['scope']
): IncomingDestinationTab {
  if (scope === 'plan') return 'tasks';
  return 'library';
}

/** Pure helper: decodes a base64 string (with or without data URL prefix) into a Uint8Array. */
export function decodeIncomingBase64ToBytes(rawBase64: string): Uint8Array {
  const cleaned = (rawBase64 || '').replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  if (!cleaned) {
    throw new Error('Incoming file payload is empty.');
  }
  if (typeof atob === 'function') {
    const binary = atob(cleaned);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  // Node.js fallback for unit testing
  return new Uint8Array(Buffer.from(cleaned, 'base64'));
}

/** Creates a browser `File` from a native Android base64 payload. */
export function decodeIncomingPayloadToFile(payload: IncomingFilePayload): File {
  const bytes = decodeIncomingBase64ToBytes(payload.base64Data);
  const safeName = (payload.fileName || 'shared-package.smax').trim() || 'shared-package.smax';
  const safeMime = payload.mimeType?.trim() || 'application/x-smax';
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new File([copy.buffer], safeName, { type: safeMime });
}

interface LaunchQueueParams {
  files?: Array<{ getFile: () => Promise<File> }>;
}

interface WindowWithIncomingBridge extends Window {
  launchQueue?: {
    setConsumer: (consumer: (params: LaunchQueueParams) => void | Promise<void>) => void;
  };
  __SMAX_HANDLE_INCOMING_FILE__?: (payload: IncomingFilePayload) => Promise<boolean>;
  __SMAX_PENDING_INCOMING_FILES__?: IncomingFilePayload[];
}

/** Reads and removes any `.smax` file queued by `public/sw.js` via Web Share Target. */
async function consumePendingServiceWorkerShare(): Promise<File[]> {
  if (typeof caches === 'undefined') return [];
  try {
    const cache = await caches.open(INCOMING_SHARE_CACHE);
    const res = await cache.match(INCOMING_SHARE_ENTRY_KEY);
    if (!res) return [];
    const fileName =
      decodeURIComponent(res.headers.get('X-Smax-File-Name') || '') || 'shared-package.smax';
    const mimeType = res.headers.get('Content-Type') || 'application/x-smax';
    const blob = await res.blob();
    await cache.delete(INCOMING_SHARE_ENTRY_KEY);
    if (blob.size === 0) return [];
    return [new File([blob], fileName, { type: mimeType })];
  } catch {
    return [];
  }
}

/**
 * Registers all incoming `.smax` listeners once on app boot.
 * Returns a cleanup function that unregisters DOM listeners.
 */
export function registerIncomingSmaxHandler(
  onReceiveFile: (file: File) => Promise<void>
): () => void {
  if (typeof window === 'undefined') return () => {};
  const win = window as WindowWithIncomingBridge;
  let disposed = false;

  const processFileSafely = async (file: File) => {
    if (disposed || !file || file.size === 0) return;
    if (!isSmaxOrSupportedPackageFile(file.name, file.type)) return;
    await onReceiveFile(file);
  };

  // 1. Native Android / Capacitor bridge (`window.__SMAX_HANDLE_INCOMING_FILE__`)
  const handlePayload = async (payload: IncomingFilePayload): Promise<boolean> => {
    if (disposed || !payload?.base64Data) return false;
    try {
      const file = decodeIncomingPayloadToFile(payload);
      await processFileSafely(file);
      return true;
    } catch {
      return false;
    }
  };
  win.__SMAX_HANDLE_INCOMING_FILE__ = handlePayload;

  // Flush any payload injected by Android MainActivity before React mounted
  if (Array.isArray(win.__SMAX_PENDING_INCOMING_FILES__) && win.__SMAX_PENDING_INCOMING_FILES__.length > 0) {
    const queued = win.__SMAX_PENDING_INCOMING_FILES__.splice(0);
    for (const p of queued) {
      void handlePayload(p);
    }
  }

  // 2. CustomEvent listener (for Capacitor plugins or inline evaluateJavascript dispatches)
  const onCustomEvent = (ev: Event) => {
    const detail = (ev as CustomEvent<IncomingFilePayload | { file?: File }>).detail;
    if (!detail) return;
    if ('file' in detail && detail.file instanceof File) {
      void processFileSafely(detail.file);
      return;
    }
    if ('base64Data' in detail && typeof detail.base64Data === 'string') {
      void handlePayload(detail as IncomingFilePayload);
    }
  };
  window.addEventListener(INCOMING_FILE_EVENT, onCustomEvent);

  // 3. PWA File Handling API (`window.launchQueue`)
  if (win.launchQueue && typeof win.launchQueue.setConsumer === 'function') {
    try {
      win.launchQueue.setConsumer(async (launchParams) => {
        if (!launchParams?.files || launchParams.files.length === 0) return;
        for (const handle of launchParams.files) {
          try {
            const file = await handle.getFile();
            await processFileSafely(file);
          } catch {
            // ignore unreadable handle
          }
        }
      });
    } catch {
      // ignore unsupported launchQueue implementation
    }
  }

  // 4. PWA Web Share Target handoff saved by `public/sw.js`
  void consumePendingServiceWorkerShare().then(async (files) => {
    for (const file of files) {
      await processFileSafely(file);
    }
  });

  // Also check when app returns to foreground (e.g. second share intent while open)
  const onVisibility = () => {
    if (document.hidden) return;
    void consumePendingServiceWorkerShare().then(async (files) => {
      for (const file of files) {
        await processFileSafely(file);
      }
    });
  };
  document.addEventListener('visibilitychange', onVisibility);

  // Clean `?open=smax` query param so reloading doesn't re-trigger confusion
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.get('open') === 'smax') {
      url.searchParams.delete('open');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
  } catch {
    // ignore malformed URL
  }

  return () => {
    disposed = true;
    window.removeEventListener(INCOMING_FILE_EVENT, onCustomEvent);
    document.removeEventListener('visibilitychange', onVisibility);
    if (win.__SMAX_HANDLE_INCOMING_FILE__ === handlePayload) {
      delete win.__SMAX_HANDLE_INCOMING_FILE__;
    }
  };
}
