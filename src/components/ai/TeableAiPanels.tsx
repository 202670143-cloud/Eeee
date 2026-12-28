import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Circle,
  ListTodo,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import {
  AI_EFFORT_OPTIONS,
  getAiEffortOption,
  summarizeTaskSteps,
  type AiEffortLevel,
  type AiTaskStep,
} from '../../core/aiAgentUi.ts';

/**
 * Teable-inspired inline live agent status card shown during active analysis / execution.
 */
export const TeableAgentStatusCard: React.FC<{
  title: string;
  statusText: string;
  isBusy?: boolean;
  onStop?: () => void;
  isAr?: boolean;
}> = ({ title, statusText, isBusy = true }) => {
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="ai-agent-status-card"
      className="w-full rounded-2xl border border-slate-200/90 dark:border-white/10 bg-slate-50/90 dark:bg-[#14171b] px-4 py-3 flex items-center justify-between gap-3 transition-colors"
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <div className="w-9 h-9 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#1c2026] text-slate-700 dark:text-slate-200 inline-flex items-center justify-center shrink-0">
          <Bot className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1 space-y-0.5">
          <p
            dir="auto"
            className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate"
          >
            {title}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
            {isBusy && (
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-sky-500 dark:bg-slate-300 animate-pulse shrink-0"
              />
            )}
            <span className="truncate">{statusText}</span>
          </p>
        </div>
      </div>

      {isBusy ? (
        <Loader2
          aria-hidden="true"
          className="w-4 h-4 text-slate-400 dark:text-slate-400 animate-spin shrink-0"
        />
      ) : (
        <Check aria-hidden="true" className="w-4 h-4 text-emerald-500 shrink-0" />
      )}
    </div>
  );
};

/**
 * Teable-inspired collapsible task progress checklist panel positioned right above the composer.
 */
export const TeableTaskProgressPanel: React.FC<{
  steps: AiTaskStep[];
  expanded: boolean;
  onToggle: () => void;
  isAr: boolean;
  isStreaming: boolean;
}> = ({ steps, expanded, onToggle, isAr, isStreaming }) => {
  if (steps.length === 0) return null;
  const summary = summarizeTaskSteps(steps);
  const progressWidth = isStreaming
    ? Math.max(12, Math.min(92, summary.percent || Math.round(100 / Math.max(1, summary.totalCount * 2))))
    : summary.percent;

  const badgeText = summary.hasFailure
    ? isAr
      ? 'توقّف'
      : 'Stopped'
    : summary.allDone
      ? isAr
        ? 'مكتمل'
        : 'Done'
      : isAr
        ? 'نكمل'
        : 'Running';

  return (
    <div
      data-testid="ai-task-progress-panel"
      className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white/95 dark:bg-[#14171b]/95 backdrop-blur-md overflow-hidden shadow-xs"
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-start cursor-pointer hover:bg-slate-50/80 dark:hover:bg-white/[0.03] transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          <ListTodo className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0" />
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            {isAr ? 'تقدّم المهمة' : 'Task progress'}
          </span>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
            {summary.fractionLabel}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ${
              summary.hasFailure
                ? 'border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                : summary.allDone
                  ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-white/12 bg-slate-100/90 dark:bg-[#1e2228] text-slate-600 dark:text-slate-300'
            }`}
          >
            {isStreaming && !summary.allDone ? (
              <RotateCcw className="w-2.5 h-2.5 animate-spin" />
            ) : null}
            <span>{badgeText}</span>
          </span>
          {expanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          ) : (
            <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
          )}
        </div>
      </button>

      {/* Thin progress bar beneath header */}
      <div className="h-[2px] w-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
        <div
          className={`h-full transition-all duration-300 ease-out ${
            summary.hasFailure
              ? 'bg-rose-500'
              : summary.allDone
                ? 'bg-emerald-500'
                : 'bg-sky-500 dark:bg-slate-200'
          }`}
          style={{ width: `${progressWidth}%` }}
        />
      </div>

      {expanded && (
        <ul className="px-3.5 py-2.5 space-y-2 text-xs">
          {steps.map((step) => {
            const label = isAr ? step.labelAr : step.labelEn;
            return (
              <li
                key={step.id}
                className={`flex items-center gap-2.5 leading-snug transition-colors ${
                  step.status === 'done'
                    ? 'text-slate-400 dark:text-slate-500'
                    : step.status === 'active'
                      ? 'text-slate-900 dark:text-slate-100 font-medium'
                      : step.status === 'failed'
                        ? 'text-rose-600 dark:text-rose-400 font-medium'
                        : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <span className="shrink-0 w-4 h-4 inline-flex items-center justify-center">
                  {step.status === 'done' ? (
                    <Check className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                  ) : step.status === 'active' ? (
                    <Loader2 className="w-3.5 h-3.5 text-sky-600 dark:text-slate-200 animate-spin" />
                  ) : step.status === 'failed' ? (
                    <AlertCircle className="w-3.5 h-3.5 text-rose-500" />
                  ) : (
                    <Circle className="w-3 h-3 text-slate-300 dark:text-slate-600" />
                  )}
                </span>
                <span dir="auto" className={step.status === 'done' ? 'line-through decoration-slate-300 dark:decoration-slate-600' : ''}>
                  {label}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

/**
 * Teable-inspired effort / reasoning depth dropdown inside the composer toolbar.
 */
export const TeableEffortSelector: React.FC<{
  value: AiEffortLevel;
  onChange: (next: AiEffortLevel) => void;
  isAr: boolean;
}> = ({ value, onChange, isAr }) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const current = getAiEffortOption(value);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const radius = 6.5;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (current.progressPct / 100) * circumference;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        data-testid="ai-effort-selector"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="h-9 px-2.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer whitespace-nowrap"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 18 18"
          aria-hidden="true"
          className="shrink-0 -rotate-90"
        >
          <circle
            cx="9"
            cy="9"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="text-slate-200 dark:text-white/15"
          />
          <circle
            cx="9"
            cy="9"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            className={
              value === 'ultra'
                ? 'text-sky-600 dark:text-slate-200'
                : value === 'balanced'
                  ? 'text-sky-500 dark:text-slate-300'
                  : 'text-emerald-500'
            }
          />
        </svg>
        <span className="truncate max-w-[130px]">
          {isAr ? current.labelAr : current.labelEn}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={isAr ? 'مستوى عمق التفكير' : 'Reasoning depth'}
          className="absolute bottom-full mb-2 start-0 z-40 w-60 rounded-2xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#191d22] shadow-xl p-1.5 space-y-0.5"
        >
          {AI_EFFORT_OPTIONS.map((opt) => {
            const selected = opt.id === value;
            return (
              <button
                key={opt.id}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onChange(opt.id);
                  setOpen(false);
                }}
                className={`w-full px-3 py-2 rounded-xl text-start flex items-start justify-between gap-2 transition-colors cursor-pointer ${
                  selected
                    ? 'bg-sky-50 dark:bg-white/10 text-slate-950 dark:text-white'
                    : 'hover:bg-slate-50 dark:hover:bg-white/[0.05] text-slate-700 dark:text-slate-200'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold">
                    {isAr ? opt.labelAr : opt.labelEn}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    {isAr ? opt.descAr : opt.descEn}
                  </p>
                </div>
                {selected && (
                  <Check className="w-3.5 h-3.5 text-sky-600 dark:text-slate-100 shrink-0 mt-0.5" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
