import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useBackHandler } from '../core/androidBack.ts';
import { detectSwipeAxis, shouldDismissBottomSheet } from '../core/touchGestures.ts';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  maxWidthClass?: string;
  zIndexClass?: string;
  closeLabel?: string;
  children: React.ReactNode;
}

const MAX_SHEET_DRAG_PX = 360;

export const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'sm:max-w-lg',
  zIndexClass = 'z-50',
  closeLabel = 'إغلاق',
  children,
}) => {
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLDivElement | null>(null);
  const gestureRef = useRef<{
    active: boolean;
    source: 'touch' | 'mouse' | null;
    startX: number;
    startY: number;
    startTime: number;
    lastDy: number;
    axis: 'none' | 'x' | 'y';
    startedInHeader: boolean;
  }>({
    active: false,
    source: null,
    startX: 0,
    startY: 0,
    startTime: 0,
    lastDy: 0,
    axis: 'none',
    startedInHeader: false,
  });
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useBackHandler(open, onClose);

  const resetGesture = useCallback(() => {
    gestureRef.current = {
      active: false,
      source: null,
      startX: 0,
      startY: 0,
      startTime: 0,
      lastDy: 0,
      axis: 'none',
      startedInHeader: false,
    };
    setDragging(false);
    setDragOffsetY(0);
  }, []);

  useEffect(() => {
    if (!open) {
      resetGesture();
      return;
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onCloseRef.current();
    }
    window.addEventListener('keydown', onKey);

    const sheet = sheetRef.current;
    const begin = (source: 'touch' | 'mouse', clientX: number, clientY: number, target: EventTarget | null) => {
      const startedInHeader = Boolean(
        target instanceof Node && headerRef.current?.contains(target)
      );
      if (
        target instanceof Element &&
        target.closest('input, textarea, select, [data-no-sheet-drag="true"]')
      ) {
        return;
      }
      // Allow dragging from header anytime, or from sheet body when scrolled to top
      if (!startedInHeader && sheet && sheet.scrollTop > 2) return;
      gestureRef.current = {
        active: true,
        source,
        startX: clientX,
        startY: clientY,
        startTime: performance.now(),
        lastDy: 0,
        axis: 'none',
        startedInHeader,
      };
    };

    const move = (
      source: 'touch' | 'mouse',
      clientX: number,
      clientY: number,
      cancelNative?: () => void
    ) => {
      const g = gestureRef.current;
      if (!g.active || g.source !== source) return;
      const dx = clientX - g.startX;
      const dy = clientY - g.startY;

      if (g.axis === 'none') {
        const nextAxis = detectSwipeAxis(dx, dy, 8);
        if (nextAxis === 'none') return;
        if (nextAxis === 'x') {
          g.active = false;
          return;
        }
        // If pulling upward inside body, let native scroll take over
        if (dy < 0 && !g.startedInHeader) {
          g.active = false;
          return;
        }
        g.axis = 'y';
        setDragging(true);
      }

      if (g.axis !== 'y') return;
      if (dy > 0) {
        if (cancelNative) cancelNative();
        const clamped = Math.min(dy, MAX_SHEET_DRAG_PX);
        g.lastDy = clamped;
        setDragOffsetY(clamped);
      } else {
        g.lastDy = 0;
        setDragOffsetY(0);
      }
    };

    const end = (source: 'touch' | 'mouse') => {
      const g = gestureRef.current;
      if (!g.active || g.source !== source) return;
      const elapsed = Math.max(1, performance.now() - g.startTime);
      const shouldClose = g.axis === 'y' && shouldDismissBottomSheet(g.lastDy, elapsed);
      resetGesture();
      if (shouldClose) onCloseRef.current();
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      begin('touch', t.clientX, t.clientY, e.target);
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      move('touch', t.clientX, t.clientY, () => {
        if (e.cancelable) e.preventDefault();
      });
    };
    const onTouchEnd = () => end('touch');
    const onTouchCancel = () => resetGesture();

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || e.button !== 0) return;
      begin('mouse', e.clientX, e.clientY, e.target);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      move('mouse', e.clientX, e.clientY);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      end('mouse');
    };

    sheet?.addEventListener('touchstart', onTouchStart, { passive: true });
    sheet?.addEventListener('touchmove', onTouchMove, { passive: false });
    sheet?.addEventListener('touchend', onTouchEnd, { passive: true });
    sheet?.addEventListener('touchcancel', onTouchCancel, { passive: true });
    sheet?.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    return () => {
      window.removeEventListener('keydown', onKey);
      sheet?.removeEventListener('touchstart', onTouchStart);
      sheet?.removeEventListener('touchmove', onTouchMove);
      sheet?.removeEventListener('touchend', onTouchEnd);
      sheet?.removeEventListener('touchcancel', onTouchCancel);
      sheet?.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [open, resetGesture]);

  if (!open) return null;

  const backdropAlpha = Math.max(0.18, Math.min(1, 1 - dragOffsetY / MAX_SHEET_DRAG_PX));

  const sheetContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title || closeLabel}
      style={{
        opacity: backdropAlpha,
        transition: dragging ? 'none' : 'opacity 200ms ease',
      }}
      className={`fixed inset-0 ${zIndexClass} bg-slate-950/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4`}
      onClick={onClose}
    >
      <div
        ref={sheetRef}
        data-smax-sheet="true"
        style={
          dragOffsetY > 0
            ? {
                transform: `translateY(${dragOffsetY}px)`,
                transition: dragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
              }
            : undefined
        }
        className={`w-full ${maxWidthClass} max-h-[90vh] overflow-y-auto overflow-x-hidden rounded-t-3xl sm:rounded-2xl border border-[var(--smax-border)] bg-[var(--smax-surface)] text-[var(--smax-text)] shadow-2xl sheet-slide-up pb-safe`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          ref={headerRef}
          className="sticky top-0 z-10 bg-[var(--smax-surface)]/95 backdrop-blur-sm px-5 pt-3 pb-3 border-b border-[var(--smax-border)] touch-pan-y select-none cursor-grab active:cursor-grabbing"
        >
          <div
            aria-hidden="true"
            className="w-10 h-1.5 rounded-full bg-[var(--smax-border-strong)]/50 mx-auto mb-2.5 sm:hidden"
          />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              {title && (
                <h2 className="text-base font-bold text-[var(--smax-text)] truncate">
                  {title}
                </h2>
              )}
              {subtitle && (
                <p className="text-xs text-[var(--smax-text-muted)] mt-0.5">{subtitle}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={closeLabel}
              className="min-w-12 min-h-12 inline-flex items-center justify-center rounded-xl border border-[var(--smax-border)] text-[var(--smax-text-secondary)] hover:bg-[var(--smax-surface-subtle)] shrink-0 cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5">{children}</div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(sheetContent, document.body) : sheetContent;
};
