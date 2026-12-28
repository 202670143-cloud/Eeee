import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Archive,
  Bell,
  BookOpen,
  ChevronRight,
  Database,
  Globe,
  HelpCircle,
  Moon,
  Palette,
  Settings,
  Share2,
  ShieldCheck,
  Star,
  Sun,
  UserCircle2,
  X,
} from 'lucide-react';
import type { AuthSession } from '../../core/subscription.ts';
import { triggerHaptic } from '../../core/haptics.ts';
import type { SettingsGroupId } from '../../screens/SettingsScreen.tsx';

interface SideDrawerMenuProps {
  open: boolean;
  onClose: () => void;
  isAr: boolean;
  isDark: boolean;
  hapticsEnabled?: boolean;
  authSession: AuthSession | null;
  onOpenSettingsGroup: (group: SettingsGroupId) => void;
  onToggleDark: () => void;
  onToggleLanguage: () => void;
  onOpenAppearanceStudio: () => void;
  onOpenFaqFeedback: () => void;
  onShareApp: () => void;
  onOpenRateApp: () => void;
}

const SWIPE_LOCK_PX = 8;
const SWIPE_CLOSE_DIST_PX = 64;
const SWIPE_CLOSE_VELOCITY = 0.35; // px / ms
const MAX_DRAWER_DRAG_PX = 340;

export const SideDrawerMenu: React.FC<SideDrawerMenuProps> = ({
  open,
  onClose,
  isAr,
  isDark,
  hapticsEnabled = true,
  authSession,
  onOpenSettingsGroup,
  onToggleDark,
  onToggleLanguage,
  onOpenAppearanceStudio,
  onOpenFaqFeedback,
  onShareApp,
  onOpenRateApp,
}) => {
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const gestureRef = useRef<{
    active: boolean;
    source: 'touch' | 'mouse' | null;
    startX: number;
    startY: number;
    startTime: number;
    lastDx: number;
    axis: 'none' | 'x' | 'y';
    startedInNav: boolean;
  }>({
    active: false,
    source: null,
    startX: 0,
    startY: 0,
    startTime: 0,
    lastDx: 0,
    axis: 'none',
    startedInNav: false,
  });
  const suppressClickRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const hapticsRef = useRef(hapticsEnabled);

  useEffect(() => {
    onCloseRef.current = onClose;
    hapticsRef.current = hapticsEnabled;
  }, [onClose, hapticsEnabled]);

  const resetGestureState = useCallback(() => {
    gestureRef.current = {
      active: false,
      source: null,
      startX: 0,
      startY: 0,
      startTime: 0,
      lastDx: 0,
      axis: 'none',
      startedInNav: false,
    };
    setIsDragging(false);
    setDragX(0);
  }, []);

  const beginSwipe = useCallback((source: 'touch' | 'mouse', clientX: number, clientY: number, target: EventTarget | null) => {
    const startedInNav = Boolean(
      target instanceof Node && navRef.current && navRef.current.contains(target)
    );
    suppressClickRef.current = false;
    gestureRef.current = {
      active: true,
      source,
      startX: clientX,
      startY: clientY,
      startTime: performance.now(),
      lastDx: 0,
      axis: 'none',
      startedInNav,
    };
  }, []);

  const moveSwipe = useCallback(
    (source: 'touch' | 'mouse', clientX: number, clientY: number, cancelNative?: () => void) => {
      const g = gestureRef.current;
      if (!g.active || g.source !== source) return;

      const dx = clientX - g.startX;
      const dy = clientY - g.startY;

      if (g.axis === 'none') {
        if (Math.abs(dx) < SWIPE_LOCK_PX && Math.abs(dy) < SWIPE_LOCK_PX) return;
        // Let vertical scrolling inside the menu work naturally
        if (g.startedInNav && Math.abs(dy) > Math.abs(dx)) {
          g.axis = 'y';
          return;
        }
        // Only lock horizontal swipe when dragging leftward (closing direction)
        if (dx < 0 && Math.abs(dx) >= Math.abs(dy) * 0.9) {
          g.axis = 'x';
          setIsDragging(true);
        } else if (Math.abs(dy) > Math.abs(dx)) {
          g.axis = 'y';
          return;
        } else {
          return;
        }
      }

      if (g.axis !== 'x') return;
      if (cancelNative) cancelNative();
      const clamped = Math.max(-MAX_DRAWER_DRAG_PX, Math.min(0, dx));
      g.lastDx = clamped;
      setDragX(clamped);
    },
    []
  );

  const endSwipe = useCallback((source: 'touch' | 'mouse') => {
    const g = gestureRef.current;
    if (!g.active || g.source !== source) return;

    const elapsed = Math.max(1, performance.now() - g.startTime);
    const velocity = g.lastDx / elapsed; // negative when swiping left
    const wasHorizontal = g.axis === 'x';
    const shouldClose =
      wasHorizontal &&
      (g.lastDx <= -SWIPE_CLOSE_DIST_PX ||
        (velocity <= -SWIPE_CLOSE_VELOCITY && g.lastDx <= -24));

    if (wasHorizontal && Math.abs(g.lastDx) > 10) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 120);
    }

    resetGestureState();
    if (shouldClose) {
      triggerHaptic('light', hapticsRef.current);
      onCloseRef.current();
    }
  }, [resetGestureState]);

  useEffect(() => {
    if (!open) {
      resetGestureState();
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const root = rootRef.current;
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      beginSwipe('touch', t.clientX, t.clientY, e.target);
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      moveSwipe('touch', t.clientX, t.clientY, () => {
        if (e.cancelable) e.preventDefault();
      });
    };
    const onTouchEnd = () => endSwipe('touch');
    const onTouchCancel = () => resetGestureState();

    // Non-passive touchmove allows locking horizontal swipe anywhere without scroll stealing
    root?.addEventListener('touchstart', onTouchStart, { passive: true });
    root?.addEventListener('touchmove', onTouchMove, { passive: false });
    root?.addEventListener('touchend', onTouchEnd, { passive: true });
    root?.addEventListener('touchcancel', onTouchCancel, { passive: true });

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      root?.removeEventListener('touchstart', onTouchStart);
      root?.removeEventListener('touchmove', onTouchMove);
      root?.removeEventListener('touchend', onTouchEnd);
      root?.removeEventListener('touchcancel', onTouchCancel);
    };
  }, [open, beginSwipe, moveSwipe, endSwipe, resetGestureState]);

  // Mouse-only pointer handlers so touch devices never double-fire
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!open || e.pointerType === 'touch' || e.button !== 0) return;
    beginSwipe('mouse', e.clientX, e.clientY, e.target);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    moveSwipe('mouse', e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    endSwipe('mouse');
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressClickRef.current = false;
    }
  };

  const runAction = (fn: () => void) => {
    triggerHaptic('light', hapticsEnabled);
    onClose();
    window.setTimeout(fn, 60);
  };

  const displayName =
    authSession?.name?.trim() || (isAr ? 'غير مسجّل الدخول' : 'Not signed in');
  const displaySub = authSession?.identifier?.trim() || '';

  const itemBaseClass =
    'w-full min-h-[46px] px-3 py-2 rounded-2xl flex items-center gap-3 text-start transition-colors hover:bg-black/[0.045] dark:hover:bg-white/[0.06] active:scale-[0.99] cursor-pointer';
  const iconBoxBase =
    'w-9 h-9 rounded-xl inline-flex items-center justify-center shrink-0';

  const rowDir = isAr ? 'rtl' : 'ltr';
  const backdropOpacity = open
    ? Math.max(0.08, Math.min(1, 1 + dragX / MAX_DRAWER_DRAG_PX))
    : 0;

  return (
    <div
      ref={rootRef}
      dir="ltr"
      aria-hidden={!open}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => resetGestureState()}
      onClickCapture={handleClickCapture}
      style={{
        touchAction: open ? 'pan-y' : undefined,
      }}
      className={`fixed inset-0 z-50 transition-opacity duration-250 select-none ${
        open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
    >
      {/* Dimmed Backdrop (supports tap & full-screen swipe to close) */}
      <button
        type="button"
        tabIndex={open ? 0 : -1}
        aria-label={isAr ? 'إغلاق القائمة' : 'Close menu'}
        onClick={onClose}
        style={{
          opacity: backdropOpacity,
          transition: isDragging ? 'none' : 'opacity 250ms ease',
        }}
        className="absolute inset-0 bg-slate-950/45 backdrop-blur-[2px] cursor-pointer"
      />

      {/* Physical LEFT Slide-Out Drawer Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={isAr ? 'القائمة الرئيسية' : 'Main menu'}
        style={{
          transform: open ? `translateX(${dragX}px)` : 'translateX(-104%)',
          transition: isDragging
            ? 'none'
            : 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
        className="absolute top-0 bottom-0 left-0 w-[min(86vw,328px)] smax-glass-dock border-y-0 border-l-0 rounded-r-[28px] flex flex-col pt-safe pb-safe select-none overflow-hidden shadow-[14px_0_48px_-12px_rgba(2,6,23,0.45)]"
      >
        {/* Drawer Header with Brand + Close X */}
        <div
          dir={rowDir}
          className="flex items-center justify-between gap-2 px-4 pt-4 pb-3 border-b border-[var(--smax-border)]/70"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {authSession?.avatarUrl && /^https:\/\//i.test(authSession.avatarUrl) ? (
              <img
                src={authSession.avatarUrl}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-[14px] object-cover border border-[var(--smax-border)] shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-[14px] bg-gradient-to-br from-sky-500 via-indigo-600 to-cyan-500 text-white shadow-[0_6px_18px_-6px_var(--smax-glow-primary)] inline-flex items-center justify-center shrink-0">
                <BookOpen className="w-5 h-5" strokeWidth={2.2} />
              </div>
            )}
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-[var(--smax-text)] truncate">
                {displayName}
              </div>
              {displaySub && (
                <div className="text-[11px] text-[var(--smax-text-muted)] truncate">
                  {displaySub}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('light', hapticsEnabled);
              onClose();
            }}
            aria-label={isAr ? 'إغلاق القائمة' : 'Close menu'}
            className="w-10 h-10 rounded-xl inline-flex items-center justify-center text-[var(--smax-text-secondary)] hover:text-[var(--smax-text)] hover:bg-black/5 dark:hover:bg-white/10 active:scale-95 transition-all shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Menu Items */}
        <nav
          ref={navRef}
          dir={rowDir}
          aria-label={isAr ? 'أقسام القائمة' : 'Menu sections'}
          className="flex-1 overflow-y-auto no-scrollbar px-2.5 py-2.5 pb-4 space-y-0.5"
        >
          {/* 1. الحساب */}
          <button
            type="button"
            onClick={() => runAction(() => onOpenSettingsGroup('account'))}
            className={itemBaseClass}
          >
            <span className={`${iconBoxBase} bg-sky-500/12 text-sky-600 dark:text-sky-400`}>
              <UserCircle2 className="w-[19px] h-[19px]" />
            </span>
            <span className="flex-1 text-[13.5px] font-semibold text-[var(--smax-text)] truncate">
              {isAr ? 'الحساب' : 'Account'}
            </span>
            <ChevronRight className={`w-4 h-4 text-[var(--smax-text-muted)]/70 ${isAr ? 'rotate-180' : ''}`} />
          </button>

          {/* 2. الأرشيف */}
          <button
            type="button"
            onClick={() => runAction(() => onOpenSettingsGroup('semesters'))}
            className={itemBaseClass}
          >
            <span className={`${iconBoxBase} bg-amber-500/12 text-amber-600 dark:text-amber-400`}>
              <Archive className="w-[19px] h-[19px]" />
            </span>
            <span className="flex-1 text-[13.5px] font-semibold text-[var(--smax-text)] truncate">
              {isAr ? 'الأرشيف' : 'Archive'}
            </span>
            <ChevronRight className={`w-4 h-4 text-[var(--smax-text-muted)]/70 ${isAr ? 'rotate-180' : ''}`} />
          </button>

          {/* 3. البيانات والتخزين */}
          <button
            type="button"
            onClick={() => runAction(() => onOpenSettingsGroup('storage'))}
            className={itemBaseClass}
          >
            <span className={`${iconBoxBase} bg-emerald-500/12 text-emerald-600 dark:text-emerald-400`}>
              <Database className="w-[19px] h-[19px]" />
            </span>
            <span className="flex-1 text-[13.5px] font-semibold text-[var(--smax-text)] truncate">
              {isAr ? 'البيانات والتخزين' : 'Storage'}
            </span>
            <ChevronRight className={`w-4 h-4 text-[var(--smax-text-muted)]/70 ${isAr ? 'rotate-180' : ''}`} />
          </button>

          <div className="my-2 mx-3 border-t border-[var(--smax-border)]/60" />

          {/* 4. الوضع الداكن */}
          <button
            type="button"
            role="switch"
            aria-checked={isDark}
            onClick={() => {
              triggerHaptic('light', hapticsEnabled);
              onToggleDark();
            }}
            className={itemBaseClass}
          >
            <span className={`${iconBoxBase} bg-indigo-500/12 text-indigo-600 dark:text-indigo-400`}>
              {isDark ? <Moon className="w-[19px] h-[19px]" /> : <Sun className="w-[19px] h-[19px]" />}
            </span>
            <span className="flex-1 text-[13.5px] font-semibold text-[var(--smax-text)] truncate">
              {isAr ? 'الوضع الداكن' : 'Dark Mode'}
            </span>
            <span
              aria-hidden="true"
              className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                isDark ? 'bg-[var(--smax-accent)] justify-end' : 'bg-slate-300 dark:bg-slate-700 justify-start'
              }`}
              dir="ltr"
            >
              <span className="w-5 h-5 rounded-full bg-white shadow-sm block" />
            </span>
          </button>

          {/* 5. الخلفيات والألوان */}
          <button
            type="button"
            onClick={() => runAction(onOpenAppearanceStudio)}
            className={itemBaseClass}
          >
            <span className={`${iconBoxBase} bg-gradient-to-br from-sky-500/18 via-indigo-500/18 to-rose-500/18 text-indigo-600 dark:text-indigo-300`}>
              <Palette className="w-[19px] h-[19px]" />
            </span>
            <span className="flex-1 text-[13.5px] font-semibold text-[var(--smax-text)] truncate">
              {isAr ? 'الخلفيات والألوان' : 'Appearance'}
            </span>
            <ChevronRight className={`w-4 h-4 text-[var(--smax-text-muted)]/70 ${isAr ? 'rotate-180' : ''}`} />
          </button>

          {/* 6. الإعدادات */}
          <button
            type="button"
            onClick={() => runAction(() => onOpenSettingsGroup('appearance'))}
            className={itemBaseClass}
          >
            <span className={`${iconBoxBase} bg-slate-500/12 text-slate-600 dark:text-slate-300`}>
              <Settings className="w-[19px] h-[19px]" />
            </span>
            <span className="flex-1 text-[13.5px] font-semibold text-[var(--smax-text)] truncate">
              {isAr ? 'الإعدادات' : 'Settings'}
            </span>
            <ChevronRight className={`w-4 h-4 text-[var(--smax-text-muted)]/70 ${isAr ? 'rotate-180' : ''}`} />
          </button>

          {/* 7. الإشعارات */}
          <button
            type="button"
            onClick={() => runAction(() => onOpenSettingsGroup('notifications'))}
            className={itemBaseClass}
          >
            <span className={`${iconBoxBase} bg-rose-500/12 text-rose-600 dark:text-rose-400`}>
              <Bell className="w-[19px] h-[19px]" />
            </span>
            <span className="flex-1 text-[13.5px] font-semibold text-[var(--smax-text)] truncate">
              {isAr ? 'الإشعارات' : 'Notifications'}
            </span>
            <ChevronRight className={`w-4 h-4 text-[var(--smax-text-muted)]/70 ${isAr ? 'rotate-180' : ''}`} />
          </button>

          {/* 8. اللغة */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light', hapticsEnabled);
              onToggleLanguage();
            }}
            className={itemBaseClass}
          >
            <span className={`${iconBoxBase} bg-cyan-500/12 text-cyan-600 dark:text-cyan-400`}>
              <Globe className="w-[19px] h-[19px]" />
            </span>
            <span className="flex-1 text-[13.5px] font-semibold text-[var(--smax-text)] truncate">
              {isAr ? 'اللغة' : 'Language'}
            </span>
            <span className="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-[var(--smax-surface-subtle)] text-[var(--smax-text-secondary)] border border-[var(--smax-border)]">
              {isAr ? 'العربية' : 'English'}
            </span>
          </button>

          <div className="my-2 mx-3 border-t border-[var(--smax-border)]/60" />

          {/* 9. الأسئلة والملاحظات */}
          <button
            type="button"
            onClick={() => runAction(onOpenFaqFeedback)}
            className={itemBaseClass}
          >
            <span className={`${iconBoxBase} bg-violet-500/12 text-violet-600 dark:text-violet-400`}>
              <HelpCircle className="w-[19px] h-[19px]" />
            </span>
            <span className="flex-1 text-[13.5px] font-semibold text-[var(--smax-text)] truncate">
              {isAr ? 'الأسئلة والملاحظات' : 'FAQ & Feedback'}
            </span>
            <ChevronRight className={`w-4 h-4 text-[var(--smax-text-muted)]/70 ${isAr ? 'rotate-180' : ''}`} />
          </button>

          {/* 10. الخصوصية */}
          <button
            type="button"
            onClick={() => runAction(() => onOpenSettingsGroup('privacy'))}
            className={itemBaseClass}
          >
            <span className={`${iconBoxBase} bg-teal-500/12 text-teal-600 dark:text-teal-400`}>
              <ShieldCheck className="w-[19px] h-[19px]" />
            </span>
            <span className="flex-1 text-[13.5px] font-semibold text-[var(--smax-text)] truncate">
              {isAr ? 'الخصوصية' : 'Privacy'}
            </span>
            <ChevronRight className={`w-4 h-4 text-[var(--smax-text-muted)]/70 ${isAr ? 'rotate-180' : ''}`} />
          </button>

          {/* 11. مشاركة */}
          <button
            type="button"
            onClick={() => runAction(onShareApp)}
            className={itemBaseClass}
          >
            <span className={`${iconBoxBase} bg-blue-500/12 text-blue-600 dark:text-blue-400`}>
              <Share2 className="w-[19px] h-[19px]" />
            </span>
            <span className="flex-1 text-[13.5px] font-semibold text-[var(--smax-text)] truncate">
              {isAr ? 'مشاركة' : 'Share'}
            </span>
          </button>

          {/* 12. التقييم */}
          <button
            type="button"
            onClick={() => runAction(onOpenRateApp)}
            className={itemBaseClass}
          >
            <span className={`${iconBoxBase} bg-amber-500/15 text-amber-500 dark:text-amber-400`}>
              <Star className="w-[19px] h-[19px]" />
            </span>
            <span className="flex-1 text-[13.5px] font-semibold text-[var(--smax-text)] truncate">
              {isAr ? 'التقييم' : 'Rate'}
            </span>
          </button>
        </nav>
      </aside>
    </div>
  );
};

export default SideDrawerMenu;
