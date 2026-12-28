import assert from 'node:assert/strict';
import {
  isEphemeralDevCacheName,
  mergeAvailableAssetUrls,
} from '../../core/neuralPackVault.ts';
import {
  arrayBufferToBase64Chunked,
  base64ToArrayBufferSafe,
  shouldRestoreFromNativeMirror,
  toSafeVaultKey,
} from '../../core/nativeFileVault.ts';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`✓ ${name}`);
}

test('isEphemeralDevCacheName only flags ephemeral shell and runtime caches', () => {
  assert.equal(isEphemeralDevCacheName('smax-shell-v1'), true);
  assert.equal(isEphemeralDevCacheName('smax-runtime-v3'), true);
  assert.equal(isEphemeralDevCacheName('smax-shell-dev-test'), true);

  assert.equal(isEphemeralDevCacheName('smax-bergamot-cache-v1'), false);
  assert.equal(isEphemeralDevCacheName('smax-neural-ar-en-v1'), false);
  assert.equal(isEphemeralDevCacheName('smax-transformers-runtime-v1'), false);
  assert.equal(isEphemeralDevCacheName('smax-fonts-v2'), false);
  assert.equal(isEphemeralDevCacheName('smax-pdfjs-v2'), false);
  assert.equal(isEphemeralDevCacheName('other-cache'), false);
  assert.equal(isEphemeralDevCacheName(''), false);
});

test('mergeAvailableAssetUrls deduplicates vault and legacy cache URLs and ignores blanks', () => {
  const merged = mergeAvailableAssetUrls(
    ['https://example.com/a.wasm', 'https://example.com/b.bin', ''],
    ['https://example.com/b.bin', 'https://example.com/c.spm', '']
  );

  assert.equal(merged.size, 3);
  assert.equal(merged.has('https://example.com/a.wasm'), true);
  assert.equal(merged.has('https://example.com/b.bin'), true);
  assert.equal(merged.has('https://example.com/c.spm'), true);
  assert.equal(merged.has(''), false);
});

test('toSafeVaultKey produces deterministic filesystem-safe keys and avoids collisions', () => {
  const a = toSafeVaultKey('https://cdn.example.com/en-ar/model.bin.gz');
  const b = toSafeVaultKey('https://cdn.example.com/ar-en/model.bin.gz');
  const aAgain = toSafeVaultKey('https://cdn.example.com/en-ar/model.bin.gz');

  assert.equal(a, aAgain);
  assert.notEqual(a, b);
  assert.match(a, /^[a-zA-Z0-9_-]+$/);
  assert.match(b, /^[a-zA-Z0-9_-]+$/);
});

test('shouldRestoreFromNativeMirror only restores when IndexedDB is empty and mirror is valid', () => {
  const validMirror = {
    version: 1,
    savedAt: '2026-12-28T10:00:00.000Z',
    settings: { language: 'ar' },
    kv: [],
    stores: { subjects: [{ id: 's1', name: 'Physics' }] },
  };

  assert.equal(shouldRestoreFromNativeMirror(0, validMirror), true);
  assert.equal(shouldRestoreFromNativeMirror(1, validMirror), false);
  assert.equal(shouldRestoreFromNativeMirror(0, null), false);
  assert.equal(
    shouldRestoreFromNativeMirror(0, {
      version: 1,
      savedAt: '2026-12-28T10:00:00.000Z',
      settings: null,
      kv: [],
      stores: {},
    }),
    false
  );
});

test('chunked base64 encode/decode preserves binary PDF bytes losslessly', () => {
  const src = new Uint8Array(70_000);
  for (let i = 0; i < src.length; i += 1) {
    src[i] = (i * 31 + 17) & 0xff;
  }
  const encoded = arrayBufferToBase64Chunked(src.buffer);
  const decoded = new Uint8Array(base64ToArrayBufferSafe(encoded));
  assert.equal(decoded.byteLength, src.byteLength);
  for (let i = 0; i < src.length; i += 1000) {
    assert.equal(decoded[i], src[i]);
  }
});

console.log(`\nAll ${passed} persistence durability tests passed.`);
