/**
 * Pure, framework-agnostic touch gesture calculations for smax.
 * Decoupled so navigation rules, RTL symmetry, edge-drawer detection,
 * rubber-band damping, and swipe-threshold physics are fully unit-tested.
 */

export const BOTTOM_BAR_ORDER = ['home', 'library', 'ai', 'tasks', 'more'] as const;
export type BottomBarSlot = (typeof BOTTOM_BAR_ORDER)[number];

export const SWIPE_AXIS_LOCK_PX = 10;
export const SWIPE_TAB_MIN_DIST_PX = 58;
export const SWIPE_TAB_FLICK_MIN_DIST_PX = 28;
export const SWIPE_TAB_FLICK_VELOCITY = 0.34; // px / ms
export const LEFT_EDGE_OPEN_ZONE_PX = 26;
export const SHEET_DISMISS_DIST_PX = 76;
export const SHEET_DISMISS_VELOCITY = 0.42; // px / ms
export const SHEET_DISMISS_FLICK_MIN_DIST_PX = 28;

export interface GesturePointDelta {
  dx: number;
  dy: number;
  elapsedMs: number;
  /** Starting X coordinate in viewport CSS pixels */
  startX: number;
}

export type GestureAxis = 'none' | 'x' | 'y';

/** Maps any active NavTab to its visual slot in the 5-slot bottom dock. */
export function resolveBottomBarSlot(activeTab: string): BottomBarSlot {
  if (
    activeTab === 'home' ||
    activeTab === 'library' ||
    activeTab === 'ai' ||
    activeTab === 'tasks'
  ) {
    return activeTab;
  }
  return 'more';
}

/** Determines whether a drag gesture should lock to horizontal, vertical, or remain undetermined. */
export function detectSwipeAxis(dx: number, dy: number, lockPx = SWIPE_AXIS_LOCK_PX): GestureAxis {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absX < lockPx && absY < lockPx) return 'none';
  // Favor vertical scrolling slightly so normal page reading never feels twitchy
  if (absY >= absX * 0.92) return 'y';
  return 'x';
}

/** True when a horizontal rightward drag started near the physical left bezel (drawer edge). */
export function isLeftEdgeDrawerSwipe(
  startX: number,
  dx: number,
  dy: number,
  elapsedMs: number
): boolean {
  if (startX > LEFT_EDGE_OPEN_ZONE_PX) return false;
  if (dx <= 0 || Math.abs(dy) > Math.abs(dx) * 1.1) return false;
  const velocity = dx / Math.max(1, elapsedMs);
  return dx >= 46 || (velocity >= 0.3 && dx >= 24);
}

/**
 * Classifies a completed horizontal drag into a step change across the bottom dock slots.
 * Physical thumb logic:
 * - RTL (Arabic): slots flow RIGHT -> LEFT (`[more] [tasks] [ai] [library] [home]`).
 *   Pulling content RIGHT (`dx > 0`) reveals the next slot to the LEFT (`+1`).
 *   Pulling content LEFT (`dx < 0`) returns to the previous slot to the RIGHT (`-1`).
 * - LTR (English): slots flow LEFT -> RIGHT (`[home] [library] [ai] [tasks] [more]`).
 *   Pulling content LEFT (`dx < 0`) reveals the next slot to the RIGHT (`+1`).
 *   Pulling content RIGHT (`dx > 0`) returns to the previous slot to the LEFT (`-1`).
 */
export function resolveTabSwipeStep(
  params: Pick<GesturePointDelta, 'dx' | 'elapsedMs'> & { isRtl: boolean }
): -1 | 0 | 1 {
  const { dx, elapsedMs, isRtl } = params;
  const absDx = Math.abs(dx);
  const velocity = absDx / Math.max(1, elapsedMs);
  const committed =
    absDx >= SWIPE_TAB_MIN_DIST_PX ||
    (velocity >= SWIPE_TAB_FLICK_VELOCITY && absDx >= SWIPE_TAB_FLICK_MIN_DIST_PX);

  if (!committed || dx === 0) return 0;
  if (isRtl) {
    return dx > 0 ? 1 : -1;
  }
  return dx < 0 ? 1 : -1;
}

/** Returns the target bottom dock slot when stepping `-1` or `+1` from the current slot. */
export function getAdjacentBottomSlot(
  currentSlot: BottomBarSlot,
  step: -1 | 1
): BottomBarSlot | null {
  const idx = BOTTOM_BAR_ORDER.indexOf(currentSlot);
  if (idx === -1) return null;
  const nextIdx = idx + step;
  if (nextIdx < 0 || nextIdx >= BOTTOM_BAR_ORDER.length) return null;
  return BOTTOM_BAR_ORDER[nextIdx];
}

/** Applies gentle physical rubber-band damping when dragging beyond tab bounds. */
export function applyRubberBandDrag(dx: number, canMoveInDirection: boolean, maxPx = 92): number {
  if (!canMoveInDirection) {
    const damped = dx * 0.2;
    return Math.max(-28, Math.min(28, damped));
  }
  const scaled = dx * 0.42;
  return Math.max(-maxPx, Math.min(maxPx, scaled));
}

/** Determines whether a downward drag on a BottomSheet should dismiss it. */
export function shouldDismissBottomSheet(dragY: number, elapsedMs: number): boolean {
  if (dragY <= 0) return false;
  const velocity = dragY / Math.max(1, elapsedMs);
  return (
    dragY >= SHEET_DISMISS_DIST_PX ||
    (velocity >= SHEET_DISMISS_VELOCITY && dragY >= SHEET_DISMISS_FLICK_MIN_DIST_PX)
  );
}

/** Checks whether the swipe started inside a control or scrollable region that owns horizontal drag. */
export function shouldIgnoreGlobalSwipeTarget(target: EventTarget | null): boolean {
  if (typeof Element === 'undefined' || !(target instanceof Element)) return false;

  // Interactive form controls, editors, sliders, canvases, dialogs, and opt-out markers
  if (
    target.closest(
      'input, textarea, select, [contenteditable="true"], [role="slider"], [role="dialog"], [aria-modal="true"], canvas, [data-no-tab-swipe="true"]'
    )
  ) {
    return true;
  }

  // Respect any horizontally scrollable container (e.g., chip strips, code blocks, wide tables)
  let node: Element | null = target;
  while (node && node !== document.body && node !== document.documentElement) {
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
      const style = window.getComputedStyle(node);
      const overflowX = style.overflowX;
      if (
        (overflowX === 'auto' || overflowX === 'scroll') &&
        node.scrollWidth > node.clientWidth + 4
      ) {
        return true;
      }
    }
    node = node.parentElement;
  }

  return false;
}
