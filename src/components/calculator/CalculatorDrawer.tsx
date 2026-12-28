import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  Atom,
  Banknote,
  Binary,
  BookOpen,
  Calculator,
  FlaskConical,
  HelpCircle,
  History,
  Home,
  NotebookPen,
  Palette,
  Percent,
  Search,
  Settings,
  Sigma,
  Sparkles,
  Table2,
  Target,
  Variable,
  X,
} from 'lucide-react';
import type { CalcTheme, KeypadMode } from './calculatorThemes.ts';

export type CalcToolView =
  | 'history'
  | 'variables'
  | 'themes'
  | 'settings'
  | 'guide'
  | 'graphing'
  | 'notebook'
  | 'units'
  | 'currency'
  | 'base_n'
  | 'equations'
  | 'finance'
  | 'math_formulas'
  | 'physics_formulas'
  | 'chem_equations'
  | 'chem_data'
  | 'periodic_table'
  | 'science_facts'
  | 'encyclopedia'
  | 'matrix'
  | 'vector'
  | 'stat'
  | 'cmplx'
  | 'distr'
  | 'constants'
  | 'si_prefixes'
  | 'calc_prompt'
  | 'solver'
  | 'help_func'
  | 'pin_pdf';

interface CalculatorDrawerProps {
  open: boolean;
  onClose: () => void;
  onGoHome?: () => void;
  theme: CalcTheme;
  isAr: boolean;
  keypadMode: KeypadMode;
  onChangeKeypadMode: (mode: KeypadMode) => void;
  onSelectTool: (tool: CalcToolView) => void;
}

interface DrawerItem {
  id: CalcToolView;
  icon: React.FC<{ className?: string }>;
  ar: string;
  en: string;
  keywords: string;
  highlight?: boolean;
}

export const CalculatorDrawer: React.FC<CalculatorDrawerProps> = ({
  open,
  onClose,
  onGoHome,
  theme,
  isAr,
  keypadMode,
  onChangeKeypadMode,
  onSelectTool,
}) => {
  const [query, setQuery] = useState('');

  const groups = useMemo<{ titleAr: string; titleEn: string; items: DrawerItem[] }[]>(
    () => [
      {
        titleAr: 'الأساسيات والتخصيص',
        titleEn: 'Core & Preferences',
        items: [
          { id: 'history', icon: History, ar: 'سجل الحاسبة', en: 'History', keywords: 'history log سجل' },
          { id: 'variables', icon: Variable, ar: 'قيم المتغيرات', en: 'Variables', keywords: 'var sto rcl متغير' },
          { id: 'themes', icon: Palette, ar: 'مظهر الآلة الحاسبة', en: 'Appearance', keywords: 'theme color مظهر لون' },
          { id: 'settings', icon: Settings, ar: 'الإعدادات', en: 'Settings', keywords: 'settings deg rad fix sci اعدادات' },
          { id: 'guide', icon: HelpCircle, ar: 'دليل التطبيق', en: 'Guide', keywords: 'guide help دليل مساعدة' },
        ],
      },
      {
        titleAr: 'الحسابات المتقدمة والهندسة',
        titleEn: 'Advanced & Engineering',
        items: [
          { id: 'equations', icon: Calculator, ar: 'حل المعادلات والأنظمة', en: 'Equation & System Solver', keywords: 'equation quadratic cubic linear system معادلة تربيعية تكعيبية نظام' },
          { id: 'base_n', icon: Binary, ar: 'المبرمج والأنظمة العددية', en: 'Programmer / Base-N', keywords: 'bin oct dec hex bitwise programmer ثنائي ست عشري برمجة' },
          { id: 'matrix', icon: Table2, ar: 'المصفوفات (حتى 4×4)', en: 'Matrices (up to 4×4)', keywords: 'matrix det rref rank eigen مصفوفة محدد' },
          { id: 'stat', icon: Sigma, ar: 'الإحصاء والانحدار الخطي', en: 'Statistics & Regression', keywords: 'stat mean median iqr regression احصاء انحدار' },
          { id: 'distr', icon: Activity, ar: 'التوزيعات الاحتمالية', en: 'Probability Distributions', keywords: 'normal binomial poisson exponential توزيع احتمالات' },
          { id: 'cmplx', icon: Target, ar: 'الأعداد المركّبة', en: 'Complex Numbers', keywords: 'complex argand polar مركب' },
          { id: 'vector', icon: ArrowLeftRight, ar: 'المتجهات ثلاثية الأبعاد', en: '3D Vectors', keywords: 'vector dot cross proj متجه' },
          { id: 'finance', icon: Percent, ar: 'المالية والنسب والقروض', en: 'Finance, Loans & %', keywords: 'finance loan emi interest discount vat مالية فائدة قرض خصم' },
        ],
      },
      {
        titleAr: 'الأدوات التفاعلية',
        titleEn: 'Interactive Tools',
        items: [
          { id: 'graphing', icon: Activity, ar: 'الرسم البياني المتقدم', en: 'Advanced Graphing', keywords: 'graph plot deriv integ رسم بياني' },
          { id: 'notebook', icon: NotebookPen, ar: 'الدفتر والبرمجة العلمية', en: 'Notebook & Scripts', keywords: 'notebook script code دفتر برمجة' },
          { id: 'units', icon: ArrowLeftRight, ar: 'محول الوحدات الشامل', en: 'Unit Converter', keywords: 'unit convert تحويل وحدات' },
          { id: 'currency', icon: Banknote, ar: 'محول العملات', en: 'Currency Converter', keywords: 'currency money عملة صرف' },
          { id: 'constants', icon: Atom, ar: 'الثوابت الفيزيائية (36)', en: 'Physical Constants (36)', keywords: 'constants ثوابت فيزيائية' },
          { id: 'si_prefixes', icon: Sigma, ar: 'بادئات النظام الدولي (24)', en: 'SI Prefixes (24)', keywords: 'si prefix nano micro mega giga بادئات' },
        ],
      },
      {
        titleAr: 'الموسوعة والمراجع العلمية',
        titleEn: 'Science Encyclopedia & Reference',
        items: [
          { id: 'encyclopedia', icon: BookOpen, ar: 'الموسوعة العلمية الشاملة', en: 'Science Encyclopedia', keywords: 'encyclopedia science volumes موسوعة علوم مجلدات', highlight: true },
          { id: 'math_formulas', icon: Sigma, ar: 'صيغ الرياضيات', en: 'Math Formulas', keywords: 'math formulas صيغ رياضيات' },
          { id: 'physics_formulas', icon: Atom, ar: 'الصيغ الفيزيائية', en: 'Physics Formulas', keywords: 'physics formulas صيغ فيزياء' },
          { id: 'chem_equations', icon: FlaskConical, ar: 'معادلات الكيمياء', en: 'Chemistry Equations', keywords: 'chemistry equations معادلات كيمياء' },
          { id: 'chem_data', icon: Target, ar: 'بيانات المواد الكيميائية', en: 'Chemical Data', keywords: 'chemical data مواد كيميائية' },
          { id: 'periodic_table', icon: Table2, ar: 'الجدول الدوري التفاعلي', en: 'Periodic Table', keywords: 'periodic table elements جدول دوري عناصر' },
          { id: 'science_facts', icon: Sparkles, ar: 'الحقائق العلمية', en: 'Science Facts', keywords: 'facts حقائق علمية' },
        ],
      },
    ],
    []
  );

  const normalizedQuery = query.trim().toLowerCase();

  const filteredGroups = useMemo(() => {
    if (!normalizedQuery) return groups;
    return groups
      .map((g) => ({
        ...g,
        items: g.items.filter((it) =>
          `${it.ar} ${it.en} ${it.keywords}`.toLowerCase().includes(normalizedQuery)
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [groups, normalizedQuery]);

  if (!open) return null;

  const pick = (tool: CalcToolView) => {
    onSelectTool(tool);
    onClose();
  };

  const rowCls =
    'w-full flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] font-medium transition-colors hover:bg-white/10 active:bg-white/15 cursor-pointer';

  return (
    <div className="fixed inset-0 z-[80] flex justify-end" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="fixed inset-0 bg-black/55 backdrop-blur-[1px]" onClick={onClose} />
      <aside
        data-floating-card="true"
        className={`relative z-10 w-[88%] max-w-[345px] h-full overflow-y-auto p-3.5 space-y-3 shadow-2xl border-s border-white/10 ${theme.drawerBg} ${theme.drawerText}`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-1">
          <span className="text-sm font-bold">{isAr ? 'أدوات الحاسبة والموسوعة' : 'Calculator & Library'}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق القائمة' : 'Close menu'}
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search input */}
        <div className="relative">
          <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 opacity-60 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isAr ? 'ابحث في الأدوات والمراجع...' : 'Search tools & references...'}
            className="w-full h-9 ps-9 pe-3 rounded-xl bg-black/25 border border-white/10 text-xs placeholder:opacity-60 focus:outline-none focus:ring-2 focus:ring-sky-400/50"
          />
        </div>

        {onGoHome && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onGoHome();
            }}
            className={`w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-2xl active:scale-[0.98] text-sm font-bold shadow cursor-pointer transition-all ${theme.accentPillBg} ${theme.accentPillText}`}
          >
            <Home className="w-4 h-4 shrink-0" />
            <span>{isAr ? 'العودة إلى الرئيسية' : 'Back to Home'}</span>
          </button>
        )}

        {/* Keypad mode toggle */}
        <div className={`rounded-2xl p-1.5 ${theme.drawerCardBg}`}>
          <div className="grid grid-cols-2 rounded-xl bg-black/25 p-1 gap-1">
            <button
              type="button"
              onClick={() => onChangeKeypadMode('full')}
              className={`py-2 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                keypadMode === 'full'
                  ? `${theme.accentPillBg} ${theme.accentPillText} shadow`
                  : `${theme.drawerMuted} hover:opacity-90`
              }`}
            >
              {isAr ? 'لوحة كاملة' : 'Full Keypad'}
            </button>
            <button
              type="button"
              onClick={() => onChangeKeypadMode('pocket')}
              className={`py-2 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                keypadMode === 'pocket'
                  ? `${theme.accentPillBg} ${theme.accentPillText} shadow`
                  : `${theme.drawerMuted} hover:opacity-90`
              }`}
            >
              {isAr ? 'لوحة الجيب' : 'Pocket Keypad'}
            </button>
          </div>
        </div>

        {/* Grouped items */}
        {filteredGroups.length === 0 ? (
          <div className="py-8 text-center text-xs opacity-65">
            {isAr ? 'لا توجد أداة مطابقة للبحث' : 'No matching tools'}
          </div>
        ) : (
          filteredGroups.map((group) => (
            <div key={group.titleEn} className={`rounded-2xl p-1.5 space-y-0.5 ${theme.drawerCardBg}`}>
              <div className="px-3 pt-1.5 pb-1 text-[10px] font-bold tracking-wide uppercase opacity-60">
                {isAr ? group.titleAr : group.titleEn}
              </div>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => pick(item.id)}
                    className={`${rowCls} ${item.highlight ? 'bg-sky-500/15 hover:bg-sky-500/25' : ''}`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${item.highlight ? 'text-sky-400' : 'opacity-85'}`}
                    />
                    <span className={`flex-1 text-start ${item.highlight ? 'font-bold' : ''}`}>
                      {isAr ? item.ar : item.en}
                    </span>
                  </button>
                );
              })}
            </div>
          ))
        )}
      </aside>
    </div>
  );
};
