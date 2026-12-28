import assert from 'node:assert/strict';
import test from 'node:test';
import {
  decodeIncomingBase64ToBytes,
  isSmaxOrSupportedPackageFile,
  resolveTargetTabForImportScope,
} from '../../core/incomingSmax.ts';
import {
  advanceTaskStepsTo,
  buildInitialAiTaskSteps,
  buildShortConversationTitle,
  classifyComposerFile,
  completeAllTaskSteps,
  dequeueAiPrompt,
  effortToGeminiThinkingLevel,
  enqueueAiPrompt,
  failActiveTaskStep,
  getAiEffortOption,
  loadAiEffortLevel,
  promptLooksActionOriented,
  removeQueuedAiPrompt,
  setTaskStepStatus,
  summarizeTaskSteps,
} from '../../core/aiAgentUi.ts';

test('isSmaxOrSupportedPackageFile accepts .smax and supported archives/MIME types and rejects unrelated files', () => {
  assert.equal(isSmaxOrSupportedPackageFile('calculus-notes.smax'), true);
  assert.equal(isSmaxOrSupportedPackageFile('backup.smaxbackup.zip'), true);
  assert.equal(isSmaxOrSupportedPackageFile('deck.ZIP'), true);
  assert.equal(isSmaxOrSupportedPackageFile('smax-full-export.json'), true);
  assert.equal(isSmaxOrSupportedPackageFile('shared.bin', 'application/x-smax'), true);
  assert.equal(isSmaxOrSupportedPackageFile('shared.bin', 'application/vnd.smax.package'), true);

  assert.equal(isSmaxOrSupportedPackageFile('book.pdf', 'application/pdf'), false);
  assert.equal(isSmaxOrSupportedPackageFile('notes.txt', 'text/plain'), false);
  assert.equal(isSmaxOrSupportedPackageFile('random.json', 'application/json'), false);
  assert.equal(isSmaxOrSupportedPackageFile(''), false);
});

test('resolveTargetTabForImportScope routes plan packages to tasks and all library/document scopes to library', () => {
  assert.equal(resolveTargetTabForImportScope('plan'), 'tasks');
  assert.equal(resolveTargetTabForImportScope('document'), 'library');
  assert.equal(resolveTargetTabForImportScope('subject'), 'library');
  assert.equal(resolveTargetTabForImportScope('library'), 'library');
  assert.equal(resolveTargetTabForImportScope('full'), 'library');
  assert.equal(resolveTargetTabForImportScope('legacy_backup'), 'library');
});

test('decodeIncomingBase64ToBytes decodes raw and data-URL base64 and rejects empty strings', () => {
  const expected = new Uint8Array([80, 75, 3, 4, 20, 0]);
  const b64 = Buffer.from(expected).toString('base64');

  const rawDecoded = decodeIncomingBase64ToBytes(b64);
  assert.deepEqual(Array.from(rawDecoded), Array.from(expected));

  const dataUrlDecoded = decodeIncomingBase64ToBytes(`data:application/x-smax;base64,${b64}`);
  assert.deepEqual(Array.from(dataUrlDecoded), Array.from(expected));

  assert.throws(() => decodeIncomingBase64ToBytes('   '), /empty/i);
});

test('AI reasoning effort helpers map cleanly to Gemini thinking levels', () => {
  assert.equal(effortToGeminiThinkingLevel('fast'), 'low');
  assert.equal(effortToGeminiThinkingLevel('balanced'), 'medium');
  assert.equal(effortToGeminiThinkingLevel('ultra'), 'high');
  assert.equal(effortToGeminiThinkingLevel(undefined), undefined);

  assert.equal(getAiEffortOption('fast').labelAr, 'سريع');
  assert.equal(getAiEffortOption('balanced').labelAr, 'متوازن');
  assert.equal(getAiEffortOption('ultra').shortAr, 'Ultra');
  assert.ok(['fast', 'balanced', 'ultra'].includes(loadAiEffortLevel()));
});

test('promptLooksActionOriented detects Arabic and English workspace mutation intents', () => {
  assert.equal(promptLooksActionOriented('أضف مهمة مراجعة الفصل الثاني غداً'), true);
  assert.equal(promptLooksActionOriented('اعمل لي خطة مذاكرة أسبوعية'), true);
  assert.equal(promptLooksActionOriented('create 5 flashcards for glycolysis'), true);
  assert.equal(promptLooksActionOriented('اشرح لي قانون أوم ببساطة'), false);
  assert.equal(promptLooksActionOriented(''), false);
});

test('AI task progress checklist transitions through context -> analyze -> apply -> persist and tracks failures', () => {
  const initial = buildInitialAiTaskSteps({
    hasAttachments: true,
    hasPdfContext: false,
    expectsActions: true,
  });
  assert.deepEqual(
    initial.map((s) => s.id),
    ['context', 'analyze', 'apply', 'persist']
  );
  assert.equal(initial[0].status, 'active');
  assert.equal(summarizeTaskSteps(initial).fractionLabel, '0/4');

  const analyzing = advanceTaskStepsTo(initial, 'analyze');
  assert.equal(analyzing[0].status, 'done');
  assert.equal(analyzing[1].status, 'active');
  assert.equal(summarizeTaskSteps(analyzing).doneCount, 1);

  const applying = advanceTaskStepsTo(analyzing, 'apply');
  assert.equal(applying[1].status, 'done');
  assert.equal(applying[2].status, 'active');
  assert.equal(summarizeTaskSteps(applying).percent, 50);

  const failed = failActiveTaskStep(applying);
  assert.equal(failed[2].status, 'failed');
  assert.equal(summarizeTaskSteps(failed).hasFailure, true);

  const patched = setTaskStepStatus(failed, 'apply', 'done');
  const done = completeAllTaskSteps(patched);
  const summary = summarizeTaskSteps(done);
  assert.equal(summary.allDone, true);
  assert.equal(summary.percent, 100);
  assert.equal(summary.fractionLabel, '4/4');
  assert.equal(summary.activeStep, null);
});

test('follow-up prompt queue preserves FIFO ordering and allows removing queued items', () => {
  let queue = enqueueAiPrompt([], {
    id: 'q1',
    text: 'أول سؤال',
    createdAt: '2026-12-28T00:00:00.000Z',
    effort: 'balanced',
  });
  // Empty prompts are ignored
  queue = enqueueAiPrompt(queue, {
    id: 'q-empty',
    text: '   ',
    createdAt: '2026-12-28T00:00:01.000Z',
    effort: 'fast',
  });
  queue = enqueueAiPrompt(queue, {
    id: 'q2',
    text: 'ثاني سؤال',
    createdAt: '2026-12-28T00:00:02.000Z',
    effort: 'ultra',
  });
  queue = enqueueAiPrompt(queue, {
    id: 'q3',
    text: 'ثالث سؤال',
    createdAt: '2026-12-28T00:00:03.000Z',
    effort: 'fast',
  });
  assert.equal(queue.length, 3);

  const afterRemove = removeQueuedAiPrompt(queue, 'q2');
  assert.deepEqual(afterRemove.map((q) => q.id), ['q1', 'q3']);

  const first = dequeueAiPrompt(afterRemove);
  assert.equal(first.next?.id, 'q1');
  assert.deepEqual(first.rest.map((q) => q.id), ['q3']);

  const empty = dequeueAiPrompt([]);
  assert.equal(empty.next, null);
  assert.equal(empty.rest.length, 0);
});

test('classifyComposerFile and buildShortConversationTitle handle supported media and truncation', () => {
  assert.equal(classifyComposerFile({ name: 'board.png', type: 'image/png' } as File), 'image');
  assert.equal(classifyComposerFile({ name: 'photo.JPG', type: '' } as File), 'image');
  assert.equal(classifyComposerFile({ name: 'chapter.pdf', type: 'application/pdf' } as File), 'pdf');
  assert.equal(classifyComposerFile({ name: 'lecture.m4a', type: 'audio/mp4' } as File), 'audio');
  assert.equal(classifyComposerFile({ name: 'archive.smax', type: 'application/x-smax' } as File), null);

  assert.equal(buildShortConversationTitle('', true), 'محادثة جديدة');
  assert.equal(buildShortConversationTitle('', false), 'New chat');
  const long = 'تطوير جدول المذاكرة الأسبوعي مع مراجعة شاملة لمادة الفيزياء الحديثة';
  const truncated = buildShortConversationTitle(long, true);
  assert.ok(truncated.endsWith('…'));
  assert.ok(truncated.length <= 43);
});
