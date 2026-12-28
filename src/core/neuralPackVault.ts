/**
 * Durable IndexedDB vault for downloaded offline neural translation packs (Bergamot WASM + models).
 *
 * Why IndexedDB instead of Cache Storage alone?
 * - Cache Storage is treated as evictable HTTP cache on Android WebView / Capacitor and mobile browsers.
 * - IndexedDB persists across app closes, service worker updates, and cache cleanups,
 *   and supports explicit `tx.commit()` flushes so newly downloaded bytes hit disk immediately.
 * - Legacy packs already sitting in Cache Storage (`smax-bergamot-cache-v1`) remain readable
 *   and are migrated into IndexedDB transparently without requiring re-download.
 */

import {
  nativeDeleteNeuralAssets,
  nativeListNeuralAssets,
  nativeReadNeuralAsset,
  nativeSaveNeuralAsset,
} from './nativeFileVault.ts';

export const NEURAL_PACKS_VAULT_DB_NAME = 'smax_neural_packs_vault_v1';
export const NEURAL_PACKS_VAULT_STORE = 'assets';

export interface VaultAssetRecord {
  url: string;
  contentType: string;
  bytes: ArrayBuffer;
  sizeBytes: number;
  savedAt: number;
}

export interface VaultAssetSummary {
  url: string;
  contentType: string;
  sizeBytes: number;
}

/**
 * Only ephemeral app-shell/runtime dev caches should ever be purged during development startup.
 * User-downloaded caches (translation packs, fonts, PDF.js offline assets) MUST be preserved.
 */
export function isEphemeralDevCacheName(cacheName: string): boolean {
  return (
    typeof cacheName === 'string' &&
    (cacheName.startsWith('smax-shell-') || cacheName.startsWith('smax-runtime-'))
  );
}

/**
 * Pure helper: decides whether an asset URL set is complete when merging IndexedDB vault keys
 * and legacy Cache Storage keys.
 */
export function mergeAvailableAssetUrls(
  vaultUrls: Iterable<string>,
  cacheUrls: Iterable<string>
): Set<string> {
  const merged = new Set<string>();
  for (const u of vaultUrls) {
    if (typeof u === 'string' && u) merged.add(u);
  }
  for (const u of cacheUrls) {
    if (typeof u === 'string' && u) merged.add(u);
  }
  return merged;
}

function commitTxSafely(tx: IDBTransaction): void {
  try {
    if (typeof tx.commit === 'function') {
      tx.commit();
    }
  } catch {
    // older engines auto-commit when idle
  }
}

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined' || !indexedDB) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(NEURAL_PACKS_VAULT_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(NEURAL_PACKS_VAULT_STORE)) {
          db.createObjectStore(NEURAL_PACKS_VAULT_STORE, { keyPath: 'url' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function normalizeToArrayBuffer(raw: unknown): ArrayBuffer | null {
  if (!raw) return null;
  if (raw instanceof ArrayBuffer) return raw.slice(0);
  if (raw instanceof Uint8Array) {
    return raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer;
  }
  return null;
}

async function saveVaultAssetIdbOnly(
  url: string,
  contentType: string,
  bytes: ArrayBuffer
): Promise<boolean> {
  if (!url || !bytes || bytes.byteLength === 0) return false;
  const db = await openVaultDb();
  if (!db) return false;
  const safeCopy = bytes.slice(0);
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(NEURAL_PACKS_VAULT_STORE, 'readwrite');
      const record: VaultAssetRecord = {
        url,
        contentType: contentType || 'application/octet-stream',
        bytes: safeCopy,
        sizeBytes: safeCopy.byteLength,
        savedAt: Date.now(),
      };
      tx.objectStore(NEURAL_PACKS_VAULT_STORE).put(record);
      commitTxSafely(tx);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
      tx.onabort = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function saveVaultAsset(
  url: string,
  contentType: string,
  bytes: ArrayBuffer
): Promise<boolean> {
  if (!url || !bytes || bytes.byteLength === 0) return false;
  const [nativeOk, idbOk] = await Promise.all([
    nativeSaveNeuralAsset(url, contentType, bytes).catch(() => false),
    saveVaultAssetIdbOnly(url, contentType, bytes).catch(() => false),
  ]);
  return nativeOk || idbOk;
}

async function getVaultAssetIdbOnly(url: string): Promise<VaultAssetRecord | null> {
  if (!url) return null;
  const db = await openVaultDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(NEURAL_PACKS_VAULT_STORE, 'readonly');
      const req = tx.objectStore(NEURAL_PACKS_VAULT_STORE).get(url);
      req.onsuccess = () => {
        const rec = req.result as
          | {
              url?: string;
              contentType?: string;
              bytes?: ArrayBuffer | Uint8Array;
              sizeBytes?: number;
              savedAt?: number;
            }
          | undefined;
        db.close();
        const buf = normalizeToArrayBuffer(rec?.bytes);
        if (!rec?.url || !buf || buf.byteLength === 0) {
          resolve(null);
          return;
        }
        resolve({
          url: rec.url,
          contentType: rec.contentType || 'application/octet-stream',
          bytes: buf,
          sizeBytes: rec.sizeBytes ?? buf.byteLength,
          savedAt: typeof rec.savedAt === 'number' ? rec.savedAt : Date.now(),
        });
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function getVaultAsset(url: string): Promise<VaultAssetRecord | null> {
  if (!url) return null;
  const fromIdb = await getVaultAssetIdbOnly(url);
  if (fromIdb) {
    // Ensure native Directory.Data has a durable copy on Android/iOS builds
    void nativeSaveNeuralAsset(fromIdb.url, fromIdb.contentType, fromIdb.bytes).catch(() => {});
    return fromIdb;
  }
  const fromNative = await nativeReadNeuralAsset(url).catch(() => null);
  if (fromNative) {
    void saveVaultAssetIdbOnly(fromNative.url, fromNative.contentType, fromNative.bytes).catch(
      () => {}
    );
    return fromNative;
  }
  return null;
}

export async function listVaultAssetUrls(): Promise<string[]> {
  const [idbKeys, nativeEntries] = await Promise.all([
    (async () => {
      const db = await openVaultDb();
      if (!db) return [];
      return new Promise<string[]>((resolve) => {
        try {
          const tx = db.transaction(NEURAL_PACKS_VAULT_STORE, 'readonly');
          const req = tx.objectStore(NEURAL_PACKS_VAULT_STORE).getAllKeys();
          req.onsuccess = () => {
            const keys = Array.isArray(req.result) ? req.result.map((k) => String(k)) : [];
            db.close();
            resolve(keys);
          };
          req.onerror = () => {
            db.close();
            resolve([]);
          };
        } catch {
          db.close();
          resolve([]);
        }
      });
    })(),
    nativeListNeuralAssets().catch(() => []),
  ]);
  const merged = new Set<string>(idbKeys);
  for (const entry of nativeEntries) {
    if (entry.url) merged.add(entry.url);
  }
  return Array.from(merged);
}

export async function listVaultAssetSummaries(): Promise<VaultAssetSummary[]> {
  const [idbRows, nativeEntries] = await Promise.all([
    (async () => {
      const db = await openVaultDb();
      if (!db) return [];
      return new Promise<VaultAssetSummary[]>((resolve) => {
        try {
          const tx = db.transaction(NEURAL_PACKS_VAULT_STORE, 'readonly');
          const rows: VaultAssetSummary[] = [];
          const cursorReq = tx.objectStore(NEURAL_PACKS_VAULT_STORE).openCursor();
          cursorReq.onsuccess = () => {
            const cursor = cursorReq.result;
            if (cursor) {
              const val = cursor.value as Partial<VaultAssetRecord> | undefined;
              const bytesLen =
                typeof val?.sizeBytes === 'number' && val.sizeBytes > 0
                  ? val.sizeBytes
                  : val?.bytes instanceof ArrayBuffer
                    ? val.bytes.byteLength
                    : 0;
              if (val?.url) {
                rows.push({
                  url: val.url,
                  contentType: val.contentType || 'application/octet-stream',
                  sizeBytes: bytesLen,
                });
              }
              cursor.continue();
            } else {
              db.close();
              resolve(rows);
            }
          };
          cursorReq.onerror = () => {
            db.close();
            resolve([]);
          };
        } catch {
          db.close();
          resolve([]);
        }
      });
    })(),
    nativeListNeuralAssets().catch(() => []),
  ]);

  const byUrl = new Map<string, VaultAssetSummary>();
  for (const row of idbRows) byUrl.set(row.url, row);
  for (const entry of nativeEntries) {
    if (!byUrl.has(entry.url)) {
      byUrl.set(entry.url, {
        url: entry.url,
        contentType: entry.contentType || 'application/octet-stream',
        sizeBytes: entry.sizeBytes,
      });
    }
  }
  return Array.from(byUrl.values());
}

export async function deleteVaultAssets(urls: Iterable<string>): Promise<void> {
  const list = Array.from(urls).filter((u) => typeof u === 'string' && u.length > 0);
  if (list.length === 0) return;
  await Promise.all([
    nativeDeleteNeuralAssets(list).catch(() => {}),
    (async () => {
      const db = await openVaultDb();
      if (!db) return;
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(NEURAL_PACKS_VAULT_STORE, 'readwrite');
          const store = tx.objectStore(NEURAL_PACKS_VAULT_STORE);
          for (const u of list) {
            store.delete(u);
          }
          commitTxSafely(tx);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => {
            db.close();
            resolve();
          };
          tx.onabort = () => {
            db.close();
            resolve();
          };
        } catch {
          db.close();
          resolve();
        }
      });
    })(),
  ]);
}

/**
 * Reads an asset from the durable IndexedDB vault first, falling back to legacy Cache Storage.
 * When found only in Cache Storage, migrates it into IndexedDB silently so future app closes
 * or WebView cache evictions cannot delete it.
 */
export async function readAssetFromVaultOrCache(
  cache: Cache | null,
  url: string
): Promise<{ contentType: string; bytes: ArrayBuffer } | null> {
  const fromVault = await getVaultAsset(url);
  if (fromVault) {
    return { contentType: fromVault.contentType, bytes: fromVault.bytes };
  }
  if (!cache) return null;
  try {
    const res = await cache.match(url);
    if (!res) return null;
    const bytes = await res.arrayBuffer();
    if (!bytes || bytes.byteLength === 0) return null;
    const contentType = res.headers.get('content-type') || 'application/octet-stream';
    void saveVaultAsset(url, contentType, bytes);
    return { contentType, bytes };
  } catch {
    return null;
  }
}
