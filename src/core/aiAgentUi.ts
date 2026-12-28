/**
 * Pure UI state helpers for the Teable-inspired AI assistant workspace:
 * - Real reasoning effort selector (`fast` / `balanced` / `ultra`)
 * - Real task-progress checklist builder & state transitions
 * - Sequential follow-up message queue manager
 */

export type AiEffortLevel = 'fast' | 'balanced' | 'ultra';

export interface AiEffortOption {
  id: AiEffortLevel;
  labelAr: string;
  labelEn: string;
  shortAr: string;
  shortEn: string;
  descAr: string;
  descEn: string;
  thinkingLevel: 'low' | 'medium' | 'high';
  progressPct: number;
}

export const AI_EFFORT_OPTIONS: readonly AiEffortOption[] = [
  {
    id: 'fast',
    labelAr: 'سريع',
    labelEn: 'Fast',
    shortAr: 'سريع',
    shortEn: 'Fast',
    descAr: 'ردود فورية وخفيفة للأسئلة اليومية',
    descEn: 'Quick, direct answers for everyday study',
    thinkingLevel: 'low',
    progressPct: 33,
  },
  {
    id: 'balanced',
    labelAr: 'متوازن',
    labelEn: 'Balanced',
    shortAr: 'متوازن',
    shortEn: 'Balanced',
    descAr: 'توازن ذكي بين السرعة وعمق التحليل',
    descEn: 'Balanced speed and analytical depth',
    thinkingLevel: 'medium',
    progressPct: 66,
  },
  {
    id: 'ultra',
    labelAr: 'مرتفع جداً Ultra',
    labelEn: 'Ultra High',
    shortAr: 'Ultra',
    shortEn: 'Ultra',
    descAr: 'أعمق تفكير لحل المسائل والخطط المعقدة',
    descEn: 'Deepest reasoning for complex problems & plans',
    thinkingLevel: 'high',
    progressPct: 100,
  },
];

export const AI_EFFORT_STORAGE_KEY = 'smax_ai_effort_level_v1';

export function loadAiEffortLevel(): AiEffortLevel {
  if (typeof window === 'undefined') return 'ultra';
  try {
    const raw = window.localStorage.getItem(AI_EFFORT_STORAGE_KEY);
    if (raw === 'fast' || raw === 'balanced' || raw === 'ultra') return raw;
  } catch {
    // ignore storage errors
  }
  return 'balanced';
}

export function saveAiEffortLevel(level: AiEffortLevel): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AI_EFFORT_STORAGE_KEY, level);
  } catch {
    // ignore storage errors
  }
}

export function getAiEffortOption(level: AiEffortLevel): AiEffortOption {
  return AI_EFFORT_OPTIONS.find((opt) => opt.id === level) ?? AI_EFFORT_OPTIONS[1];
}

export function effortToGeminiThinkingLevel(level?: AiEffortLevel): 'low' | 'medium' | 'high' | undefined {
  if (level === 'fast') return 'low';
  if (level === 'balanced') return 'medium';
  if (level === 'ultra') return 'high';
  return undefined;
}

export type TaskStepStatus = 'pending' | 'active' | 'done' | 'failed';

export interface AiTaskStep {
  id: string;
  labelAr: string;
  labelEn: string;
  status: TaskStepStatus;
}

export interface AiTaskProgressSummary {
  doneCount: number;
  totalCount: number;
  fractionLabel: string;
  percent: number;
  activeStep: AiTaskStep | null;
  allDone: boolean;
  hasFailure: boolean;
}

export function buildInitialAiTaskSteps(params: {
  hasAttachments: boolean;
  hasPdfContext: boolean;
  expectsActions: boolean;
}): AiTaskStep[] {
  const steps: AiTaskStep[] = [];
  if (params.hasAttachments || params.hasPdfContext) {
    steps.push({
      id: 'context',
      labelAr: params.hasAttachments
        ? 'قراءة المرفقات واستخراج السياق الدراسي'
        : 'مراجعة سياق الصفحة المفتوحة وبيانات المساحة',
      labelEn: params.hasAttachments
        ? 'Reading attachments and extracting context'
        : 'Checking open PDF page and workspace data',
      status: 'active',
    });
  } else {
    steps.push({
      id: 'context',
      labelAr: 'مراجعة الطلب وحالة الخطة الدراسية محلياً',
      labelEn: 'Reviewing prompt and local workspace state',
      status: 'active',
    });
  }

  steps.push({
    id: 'analyze',
    labelAr: 'تحليل السؤال وإعداد الإجابة الدقيقة',
    labelEn: 'Analyzing request and generating response',
    status: 'pending',
  });

  if (params.expectsActions) {
    steps.push({
      id: 'apply',
      labelAr: 'تطبيق التعديلات المطلوبة في قاعدة البيانات المحلية',
      labelEn: 'Applying requested updates to local database',
      status: 'pending',
    });
  }

  steps.push({
    id: 'persist',
    labelAr: 'حفظ المحادثة محلياً على جهازك',
    labelEn: 'Saving conversation locally on device',
    status: 'pending',
  });

  return steps;
}

export function promptLooksActionOriented(prompt: string): boolean {
  const clean = (prompt || '').trim();
  if (!clean) return false;
  return /(?:أضف|اضف|عدّل|عدل|احذف|امسح|غيّر|غير|فعّل|فعل|يفعل|انقل|أنشئ|انشئ|سوّي|سوي|رتّب|رتب|استخرج|اعمل|جدول|خطه|خطة|محاضرات|اختبار|مهمة|بطاقات|add|create|delete|remove|edit|update|schedule|plan|build|extract|flashcard)/i.test(
    clean
  );
}

export function setTaskStepStatus(
  steps: AiTaskStep[],
  targetId: string,
  status: TaskStepStatus
): AiTaskStep[] {
  return steps.map((s) => (s.id === targetId ? { ...s, status } : s));
}

export function advanceTaskStepsTo(steps: AiTaskStep[], activeId: string): AiTaskStep[] {
  const targetIdx = steps.findIndex((s) => s.id === activeId);
  if (targetIdx === -1) return steps;
  return steps.map((s, idx) => {
    if (idx < targetIdx) return { ...s, status: s.status === 'failed' ? 'failed' : 'done' };
    if (idx === targetIdx) return { ...s, status: 'active' };
    return s.status === 'done' ? s : { ...s, status: 'pending' };
  });
}

export function completeAllTaskSteps(steps: AiTaskStep[]): AiTaskStep[] {
  return steps.map((s) => ({ ...s, status: s.status === 'failed' ? 'failed' : 'done' }));
}

export function failActiveTaskStep(steps: AiTaskStep[]): AiTaskStep[] {
  const activeIdx = steps.findIndex((s) => s.status === 'active');
  if (activeIdx === -1) {
    return steps.map((s, idx) => (idx === 0 ? { ...s, status: 'failed' } : s));
  }
  return steps.map((s, idx) => (idx === activeIdx ? { ...s, status: 'failed' } : s));
}

export function summarizeTaskSteps(steps: AiTaskStep[]): AiTaskProgressSummary {
  const totalCount = steps.length;
  const doneCount = steps.filter((s) => s.status === 'done').length;
  const hasFailure = steps.some((s) => s.status === 'failed');
  const activeStep = steps.find((s) => s.status === 'active') ?? null;
  const percent = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
  return {
    doneCount,
    totalCount,
    fractionLabel: `${doneCount}/${totalCount}`,
    percent,
    activeStep,
    allDone: totalCount > 0 && doneCount === totalCount,
    hasFailure,
  };
}

export interface QueuedAiPrompt {
  id: string;
  text: string;
  createdAt: string;
  effort: AiEffortLevel;
}

export function enqueueAiPrompt(queue: QueuedAiPrompt[], item: QueuedAiPrompt): QueuedAiPrompt[] {
  if (!item.text.trim()) return queue;
  return [...queue, item];
}

export function dequeueAiPrompt(
  queue: QueuedAiPrompt[]
): { next: QueuedAiPrompt | null; rest: QueuedAiPrompt[] } {
  if (queue.length === 0) return { next: null, rest: [] };
  const [next, ...rest] = queue;
  return { next, rest };
}

export function removeQueuedAiPrompt(queue: QueuedAiPrompt[], id: string): QueuedAiPrompt[] {
  return queue.filter((q) => q.id !== id);
}

/** Filters drag/drop or clipboard files by supported AI attachment types. */
export function classifyComposerFile(file: File): 'image' | 'audio' | 'pdf' | null {
  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(name)) return 'image';
  if (mime === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (mime.startsWith('audio/') || /\.(mp3|m4a|wav|ogg|opus|aac|webm|flac)$/i.test(name)) return 'audio';
  return null;
}

export function buildShortConversationTitle(rawTitle: string | undefined, isAr: boolean): string {
  const clean = (rawTitle || '').replace(/\s+/g, ' ').trim();
  if (!clean) return isAr ? 'محادثة جديدة' : 'New chat';
  return clean.length > 42 ? `${clean.slice(0, 42)}…` : clean;
}
