import { useEffect, useRef } from 'react';
import {
  applyRubberBandDrag,
  detectSwipeAxis,
  getAdjacentBottomSlot,
  isLeftEdgeDrawerSwipe,
  LEFT_EDGE_OPEN_ZONE_PX,
  resolveBottomBarSlot,
  resolveTabSwipeStep,
  shouldIgnoreGlobalSwipeTarget,
  type BottomBarSlot,
  type GestureAxis,
} from './touchGestures.ts';

interface UseAppTouchGesturesOptions {
  /** Active screen tab id */
  activeTab: string;
  /** Disable gestures when dialogs, reader, onboarding, calculator, or desktop sidebar are active */
  enabled: boolean;
  /** True when layout is Arabic RTL */
  isRtl: boolean;
  /** Ref to the active viewport container that receives live 60fps translate3d feedback */
  stageRef: React.RefObject<HTMLElement | null>;
  /** Called when the user swipes to another bottom dock slot */
  onNavigateSlot: (slot: BottomBarSlot, direction: 'from-left' | 'from-right') => void;
  /** Called when the user swipes right from the physical left screen edge */
  onOpenDrawer: () => void;
}

/**
 * Silky 60fps global touch & pointer swipe controller.
 * Manipulates `stageRef.current.style.transform` directly during drag so zero React
 * re-renders occur per pixel. Respects vertical scrolling, horizontal scrollers,
 * form controls, modals, and the PDF reader.
 */
export function useAppTouchGestures({
  activeTab,
  enabled,
  isRtl,
  stageRef,
  onNavigateSlot,
  onOpenDrawer,
}: UseAppTouchGesturesOptions): void {
  const optionsRef = useRef({ activeTab, enabled, isRtl, onNavigateSlot, onOpenDrawer });
  useEffect(() => {
    optionsRef.current = { activeTab, enabled, isRtl, onNavigateSlot, onOpenDrawer };
  }, [activeTab, enabled, isRtl, onNavigateSlot, onOpenDrawer]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let active = false;
    let source: 'touch' | 'mouse' | null = null;
    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let lastDx = 0;
    let lastDy = 0;
    let axis: GestureAxis = 'none';
    let isEdgeCandidate = false;
    let suppressClick = false;

    const resetStageTransform = (animate = true) => {
      const el = stageRef.current;
      if (!el) return;
      if (animate) {
        el.style.transition = 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)';
        el.style.transform = 'translate3d(0px, 0px, 0px)';
        window.setTimeout(() => {
          if (stageRef.current === el && !active) {
            el.style.transition = '';
            el.style.transform = '';
          }
        }, 230);
      } else {
        el.style.transition = '';
        el.style.transform = '';
      }
    };

    const resetState = (animateStage = true) => {
      active = false;
      source = null;
      axis = 'none';
      lastDx = 0;
      lastDy = 0;
      isEdgeCandidate = false;
      resetStageTransform(animateStage);
    };

    const isViewportMobile = () => window.innerWidth < 1024;

    const handleStart = (
      kind: 'touch' | 'mouse',
      clientX: number,
      clientY: number,
      target: EventTarget | null
    ) => {
      const { enabled: isEnabled } = optionsRef.current;
      if (!isEnabled || !isViewportMobile()) return;

      // Allow left-edge drawer swipe even if pointer starts on subtle edge content (but not dialogs/inputs)
      const edgeCandidate = clientX <= LEFT_EDGE_OPEN_ZONE_PX;
      if (!edgeCandidate && shouldIgnoreGlobalSwipeTarget(target)) return;
      if (
        edgeCandidate &&
        target instanceof Element &&
        target.closest('[role="dialog"], [aria-modal="true"], input, textarea, select')
      ) {
        return;
      }

      active = true;
      source = kind;
      startX = clientX;
      startY = clientY;
      startTime = performance.now();
      lastDx = 0;
      lastDy = 0;
      axis = 'none';
      isEdgeCandidate = edgeCandidate;
    };

    const handleMove = (kind: 'touch' | 'mouse', clientX: number, clientY: number) => {
      if (!active || source !== kind) return;
      const dx = clientX - startX;
      const dy = clientY - startY;
      lastDx = dx;
      lastDy = dy;

      if (axis === 'none') {
        const nextAxis = detectSwipeAxis(dx, dy);
        if (nextAxis === 'none') return;
        axis = nextAxis;
        if (axis === 'y') {
          active = false;
          source = null;
          return;
        }
      }

      if (axis !== 'x') return;

      // When dragging rightward from left bezel, let drawer gesture handle visually without shifting page
      if (isEdgeCandidate && dx > 0) return;

      const { activeTab: tab, isRtl: rtl } = optionsRef.current;
      const currentSlot = resolveBottomBarSlot(tab);
      const stepDir: -1 | 1 = rtl ? (dx > 0 ? 1 : -1) : dx < 0 ? 1 : -1;
      const canMove = Boolean(getAdjacentBottomSlot(currentSlot, stepDir));
      const offset = applyRubberBandDrag(dx, canMove);

      const el = stageRef.current;
      if (el) {
        el.style.transition = 'none';
        el.style.transform = `translate3d(${offset}px, 0px, 0px)`;
      }
    };

    const handleEnd = (kind: 'touch' | 'mouse') => {
      if (!active || source !== kind) return;
      const elapsedMs = Math.max(1, performance.now() - startTime);
      const { activeTab: tab, isRtl: rtl, onNavigateSlot: navSlot, onOpenDrawer: openDrawer } =
        optionsRef.current;
      const wasHorizontal = axis === 'x';
      const finalDx = lastDx;
      const finalDy = lastDy;
      const edge = isEdgeCandidate;

      if (wasHorizontal && Math.abs(finalDx) > 14) {
        suppressClick = true;
        window.setTimeout(() => {
          suppressClick = false;
        }, 120);
      }

      if (edge && isLeftEdgeDrawerSwipe(startX, finalDx, finalDy, elapsedMs)) {
        resetState(false);
        openDrawer();
        return;
      }

      if (wasHorizontal) {
        const step = resolveTabSwipeStep({ dx: finalDx, elapsedMs, isRtl: rtl });
        if (step !== 0) {
          const currentSlot = resolveBottomBarSlot(tab);
          const nextSlot = getAdjacentBottomSlot(currentSlot, step);
          if (nextSlot) {
            // Clear inline transform immediately so the directional enter animation plays cleanly
            resetState(false);
            const direction: 'from-left' | 'from-right' =
              finalDx > 0 ? 'from-left' : 'from-right';
            navSlot(nextSlot, direction);
            return;
          }
        }
      }

      resetState(true);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        resetState(true);
        return;
      }
      const t = e.touches[0];
      handleStart('touch', t.clientX, t.clientY, e.target);
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      handleMove('touch', t.clientX, t.clientY);
    };
    const onTouchEnd = () => handleEnd('touch');
    const onTouchCancel = () => resetState(true);

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      handleStart('mouse', e.clientX, e.clientY, e.target);
    };
    const onMouseMove = (e: MouseEvent) => handleMove('mouse', e.clientX, e.clientY);
    const onMouseUp = () => handleEnd('mouse');

    const onClickCapture = (e: MouseEvent) => {
      if (suppressClick) {
        e.preventDefault();
        e.stopPropagation();
        suppressClick = false;
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchCancel, { passive: true });
    window.addEventListener('mousedown', onMouseDown, { passive: true });
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('mouseup', onMouseUp, { passive: true });
    window.addEventListener('click', onClickCapture, true);

    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchCancel);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('click', onClickCapture, true);
      resetStageTransform(false);
    };
  }, [stageRef]);
}
