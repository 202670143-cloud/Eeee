import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyRubberBandDrag,
  detectSwipeAxis,
  getAdjacentBottomSlot,
  isLeftEdgeDrawerSwipe,
  resolveBottomBarSlot,
  resolveTabSwipeStep,
  shouldDismissBottomSheet,
} from '../../core/touchGestures.ts';

test('resolveBottomBarSlot maps core tabs directly and overflow routes to more', () => {
  assert.equal(resolveBottomBarSlot('home'), 'home');
  assert.equal(resolveBottomBarSlot('library'), 'library');
  assert.equal(resolveBottomBarSlot('ai'), 'ai');
  assert.equal(resolveBottomBarSlot('tasks'), 'tasks');
  assert.equal(resolveBottomBarSlot('review'), 'more');
  assert.equal(resolveBottomBarSlot('subjects'), 'more');
  assert.equal(resolveBottomBarSlot('focus'), 'more');
  assert.equal(resolveBottomBarSlot('settings'), 'more');
});

test('detectSwipeAxis respects slight vertical reading bias and locks clean horizontal swipes', () => {
  assert.equal(detectSwipeAxis(4, 3), 'none');
  assert.equal(detectSwipeAxis(15, 22), 'y');
  assert.equal(detectSwipeAxis(22, 21), 'y');
  assert.equal(detectSwipeAxis(42, 10), 'x');
  assert.equal(detectSwipeAxis(-38, 8), 'x');
});

test('resolveTabSwipeStep handles RTL Arabic and LTR English thumb symmetry accurately', () => {
  // Arabic RTL: dragging RIGHT (+dx) pulls next slot on the left (+1)
  assert.equal(resolveTabSwipeStep({ dx: 90, elapsedMs: 260, isRtl: true }), 1);
  assert.equal(resolveTabSwipeStep({ dx: -90, elapsedMs: 260, isRtl: true }), -1);
  // Quick flick commits even below full distance threshold
  assert.equal(resolveTabSwipeStep({ dx: 36, elapsedMs: 80, isRtl: true }), 1);
  // Short slow wiggle does not switch tabs
  assert.equal(resolveTabSwipeStep({ dx: 22, elapsedMs: 300, isRtl: true }), 0);

  // English LTR: dragging LEFT (-dx) pulls next slot on the right (+1)
  assert.equal(resolveTabSwipeStep({ dx: -90, elapsedMs: 260, isRtl: false }), 1);
  assert.equal(resolveTabSwipeStep({ dx: 90, elapsedMs: 260, isRtl: false }), -1);
});

test('getAdjacentBottomSlot walks home -> library -> ai -> tasks -> more with safe bounds', () => {
  assert.equal(getAdjacentBottomSlot('home', -1), null);
  assert.equal(getAdjacentBottomSlot('home', 1), 'library');
  assert.equal(getAdjacentBottomSlot('library', 1), 'ai');
  assert.equal(getAdjacentBottomSlot('ai', 1), 'tasks');
  assert.equal(getAdjacentBottomSlot('tasks', 1), 'more');
  assert.equal(getAdjacentBottomSlot('more', 1), null);
  assert.equal(getAdjacentBottomSlot('more', -1), 'tasks');
});

test('isLeftEdgeDrawerSwipe detects rightward swipes from physical left bezel only', () => {
  assert.equal(isLeftEdgeDrawerSwipe(10, 65, 4, 220), true);
  assert.equal(isLeftEdgeDrawerSwipe(18, 30, 3, 70), true); // fast flick
  assert.equal(isLeftEdgeDrawerSwipe(60, 120, 4, 200), false); // not from left edge
  assert.equal(isLeftEdgeDrawerSwipe(10, -50, 4, 150), false); // wrong direction
  assert.equal(isLeftEdgeDrawerSwipe(10, 50, 80, 200), false); // too vertical
});

test('applyRubberBandDrag damps out-of-bounds pulls and clamps in-bounds translation', () => {
  const out = applyRubberBandDrag(120, false);
  assert.ok(out > 0 && out <= 28);
  const inBounds = applyRubberBandDrag(120, true);
  assert.ok(inBounds > out && inBounds <= 92);
  assert.equal(applyRubberBandDrag(-500, false), -28);
  assert.equal(applyRubberBandDrag(-500, true), -92);
});

test('shouldDismissBottomSheet honors distance and velocity thresholds', () => {
  assert.equal(shouldDismissBottomSheet(95, 400), true);
  assert.equal(shouldDismissBottomSheet(38, 70), true); // fast flick down
  assert.equal(shouldDismissBottomSheet(30, 300), false);
  assert.equal(shouldDismissBottomSheet(-50, 100), false);
});
