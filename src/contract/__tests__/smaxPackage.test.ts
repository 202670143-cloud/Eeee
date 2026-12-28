import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSmaxFilename,
  isValidSmaxPackageManifest,
  mergeDocAnnotationsNonDestructive,
  mergePlannerDataNonDestructive,
  mergePlannerMetaNonDestructive,
  mergeRecordsById,
  mergeStringArrayUnique,
  mergeTranslationHistoryRaw,
  mergeTranslationMemoryRaw,
} from '../../core/smaxMerge.ts';
import {
  createSmaxArchiveUint8Array,
  parseSmaxArchive,
} from '../../core/smaxPackage.ts';

test('mergeRecordsById preserves all existing items, adds new items, and never lets soft-deletes wipe active items', () => {
  const existing = [
    { id: 'doc-1', name: 'Existing Book', updatedAt: '2026-01-10T10:00:00.000Z', rev: 2, deletedAt: null },
    { id: 'doc-2', name: 'Local Active', updatedAt: '2026-01-10T10:00:00.000Z', rev: 1, deletedAt: null },
  ];
  const incoming = [
    // Soft-deleted copy of doc-2 must NOT delete local active doc-2
    { id: 'doc-2', name: 'Deleted Elsewhere', updatedAt: '2026-01-12T10:00:00.000Z', rev: 5, deletedAt: '2026-01-12T10:00:00.000Z' },
    // Newer copy of doc-1 updates cleanly
    { id: 'doc-1', name: 'Existing Book v2', updatedAt: '2026-01-11T10:00:00.000Z', rev: 3, deletedAt: null },
    // Brand new item is added alongside existing items
    { id: 'doc-3', name: 'Friend Shared Book', updatedAt: '2026-01-11T12:00:00.000Z', rev: 1, deletedAt: null },
  ];

  const { merged, added, updated } = mergeRecordsById(existing, incoming);
  assert.equal(merged.length, 3);
  assert.equal(added, 1);
  assert.equal(updated, 1);

  const byId = new Map(merged.map((r) => [r.id, r]));
  assert.equal(byId.get('doc-1')?.name, 'Existing Book v2');
  assert.equal(byId.get('doc-2')?.deletedAt, null);
  assert.equal(byId.get('doc-2')?.name, 'Local Active');
  assert.equal(byId.get('doc-3')?.name, 'Friend Shared Book');
});

test('mergePlannerDataNonDestructive adds imported plan without deleting existing plans or lectures', () => {
  const existing = {
    activePlanId: 'plan-1',
    plans: [
      {
        id: 'plan-1',
        title: 'الخطة الحالية',
        lectures: [{ id: 'lec-1', subjectName: 'فيزياء' }],
      },
    ],
    events: [{ id: 'ev-1', title: 'واجب قديم' }],
  };

  const incoming = {
    activePlanId: 'plan-2',
    plans: [
      // Same plan ID brings an additional lecture
      {
        id: 'plan-1',
        title: 'نسخة قديمة',
        lectures: [
          { id: 'lec-1', subjectName: 'فيزياء' },
          { id: 'lec-2', subjectName: 'رياضيات' },
        ],
      },
      // Entirely new plan imported from friend
      {
        id: 'plan-2',
        title: 'خطة الفصل الجديد',
        lectures: [{ id: 'lec-3', subjectName: 'كيمياء' }],
      },
    ],
    events: [{ id: 'ev-2', title: 'اختبار جديد' }],
  };

  const { merged, plansAdded, lecturesAdded, eventsAdded } = mergePlannerDataNonDestructive(
    existing,
    incoming
  );
  assert.equal(plansAdded, 1);
  assert.equal(lecturesAdded, 2);
  assert.equal(eventsAdded, 1);
  assert.equal(merged.activePlanId, 'plan-1');
  assert.equal(merged.plans?.length, 2);
  assert.equal(merged.events?.length, 2);

  const plan1 = (merged.plans as Array<{ id: string; lectures: Array<{ id: string }> }>).find(
    (p) => p.id === 'plan-1'
  );
  assert.deepEqual(
    plan1?.lectures.map((l) => l.id).sort(),
    ['lec-1', 'lec-2']
  );
});

test('mergePlannerMetaNonDestructive preserves local theme customizations while adding imported entries', () => {
  const merged = mergePlannerMetaNonDestructive(
    {
      activePlanId: 'plan-1',
      planThemes: { 'plan-1': 'emerald' },
      eventSubjects: { 'ev-1': 'فيزياء' },
    },
    {
      activePlanId: 'plan-2',
      planThemes: { 'plan-1': 'amber', 'plan-2': 'indigo' },
      eventSubjects: { 'ev-2': 'كيمياء' },
    }
  );
  assert.equal(merged.activePlanId, 'plan-1');
  assert.equal(merged.planThemes?.['plan-1'], 'emerald');
  assert.equal(merged.planThemes?.['plan-2'], 'indigo');
  assert.equal(merged.eventSubjects?.['ev-1'], 'فيزياء');
  assert.equal(merged.eventSubjects?.['ev-2'], 'كيمياء');
});

test('mergeDocAnnotationsNonDestructive keeps stickers and drawing strokes from both devices', () => {
  const { merged, pinsAdded, strokesAdded } = mergeDocAnnotationsNonDestructive(
    {
      pins: [
        { id: 'pin-local', page: 1, x: 0.2, y: 0.3, text: 'ملاحظتي', updatedAt: 1000 },
      ],
      strokes: {
        '1': [{ id: 'stroke-a', color: '#ff0000' }],
      },
    },
    {
      pins: [
        { id: 'pin-local', page: 1, x: 0.2, y: 0.3, text: 'ملاحظة قديمة', updatedAt: 500 },
        { id: 'pin-friend', page: 2, x: 0.5, y: 0.4, text: 'ملصق الصديق', updatedAt: 1500 },
      ],
      strokes: {
        '1': [
          { id: 'stroke-a', color: '#ff0000' },
          { id: 'stroke-b', color: '#0000ff' },
        ],
        '2': [{ id: 'stroke-c', color: '#00ff00' }],
      },
    }
  );

  assert.equal(pinsAdded, 1);
  assert.equal(strokesAdded, 2);
  assert.equal(merged.pins.length, 2);
  assert.equal(merged.pins.find((p) => p.id === 'pin-local')?.text, 'ملاحظتي');
  assert.equal(merged.pins.find((p) => p.id === 'pin-friend')?.text, 'ملصق الصديق');
  assert.equal(merged.strokes['1'].length, 2);
  assert.equal(merged.strokes['2'].length, 1);
});

test('mergeTranslationMemoryRaw, mergeTranslationHistoryRaw, and mergeStringArrayUnique merge cleanly', () => {
  const mem = mergeTranslationMemoryRaw(
    JSON.stringify({ energy: 'طاقة', force: 'قوة' }),
    JSON.stringify({ force: 'قوة قديمة', mass: 'كتلة' })
  );
  assert.deepEqual(JSON.parse(mem!), { mass: 'كتلة', energy: 'طاقة', force: 'قوة' });

  const hist = mergeTranslationHistoryRaw(
    JSON.stringify([{ id: 'h1', source: 'hello', target: 'مرحبا' }]),
    JSON.stringify([
      { id: 'h1', source: 'hello', target: 'مرحبا' },
      { id: 'h2', source: 'book', target: 'كتاب' },
    ])
  );
  assert.equal(JSON.parse(hist!).length, 2);

  assert.deepEqual(mergeStringArrayUnique(['en-ar'], ['en-ar', 'ar-en']), ['en-ar', 'ar-en']);
});

test('buildSmaxFilename preserves Arabic names and removes unsafe filesystem characters', () => {
  assert.equal(buildSmaxFilename('محاضرة: الفيزياء / 1.pdf'), 'محاضرة_الفيزياء_1.smax');
  assert.equal(buildSmaxFilename(''), 'smax_item.smax');
});

test('.smax archive round-trips PDF binary bytes, stickers, strokes, and pin media attachments intact', async () => {
  const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0xde, 0xad]);
  const stickerImgBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 42, 99]);

  const { bytes, manifest } = await createSmaxArchiveUint8Array({
    scope: 'document',
    title: 'تشريح 101',
    data: {
      documents: [
        {
          id: 'doc-shared-1',
          name: 'تشريح 101.pdf',
          contentHash: 'hash_anatomy_101',
          pageCount: 12,
          size: pdfBytes.byteLength,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          deviceId: 'dev-a',
          rev: 1,
          deletedAt: null,
        } as never,
      ],
      pdfAnnotations: [
        {
          docId: 'doc-shared-1',
          pins: [
            { id: 'pin-1', page: 3, x: 0.42, y: 0.67, label: 'ملصق مهم', mediaId: 'pin_media_img_1' },
          ],
          strokes: {
            '3': [{ id: 'st-1', color: '#0284c7', points: [[0.1, 0.2], [0.4, 0.5]] }],
          },
        },
      ],
    },
    pdfs: [{ contentHash: 'hash_anatomy_101', bytes: pdfBytes }],
    pinMedia: [
      {
        id: 'pin_media_img_1',
        mimeType: 'image/png',
        origFileName: 'sticker.png',
        bytes: stickerImgBytes,
      },
    ],
  });

  assert.equal(isValidSmaxPackageManifest(manifest), true);
  assert.equal(manifest.counts.documents, 1);
  assert.equal(manifest.counts.pdfs, 1);
  assert.equal(manifest.counts.pins, 1);
  assert.equal(manifest.counts.strokes, 1);
  assert.equal(manifest.counts.mediaFiles, 1);

  const parsed = await parseSmaxArchive(bytes);
  assert.equal(parsed.manifest.scope, 'document');
  assert.equal(parsed.manifest.title, 'تشريح 101');
  assert.equal(parsed.data.pdfAnnotations?.[0].pins.length, 1);
  assert.deepEqual(
    (parsed.data.pdfAnnotations?.[0].pins[0] as { x: number; y: number; mediaId: string }).mediaId,
    'pin_media_img_1'
  );

  // Verify binary PDF & sticker image survived byte-for-byte
  const extractedPdf = await parsed.zip.file(parsed.manifest.pdfEntries[0].fileName)!.async('uint8array');
  assert.deepEqual(extractedPdf, pdfBytes);

  const extractedSticker = await parsed.zip
    .file(parsed.manifest.pinMediaEntries[0].fileName)!
    .async('uint8array');
  assert.deepEqual(extractedSticker, stickerImgBytes);
});
