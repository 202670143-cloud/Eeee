import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, Trash2 } from 'lucide-react';
import { type AngleUnit, evaluateExpression, formatCalculatorNumber } from '../../contract/calculator.ts';

const NOTEBOOK_STORAGE_KEY = 'smax_calc_notebook_v1';

const TEMPLATES: Array<{ id: string; labelAr: string; labelEn: string; code: string }> = [
  {
    id: 'geometry',
    labelAr: 'هندسة وتكامل',
    labelEn: 'Geometry & Calculus',
    code: [
      '# مثال سريع — الدفتر والبرمجة',
      'a = 12',
      'b = 5',
      'hyp = sqrt(a^2 + b^2)',
      'area = 0.5 * a * b',
      'integ(x^2, 0, 3)',
      'deriv(sin(x), 0)',
    ].join('\n'),
  },
  {
    id: 'kinematics',
    labelAr: 'حركة ومقذوفات',
    labelEn: 'Kinematics',
    code: [
      '# مقذوف بزاوية 30° وسرعة 25 م/ث',
      'v0 = 25',
      'angle = 30',
      'g = 9.80665',
      'range = (v0^2 * sin(2 * angle)) / g',
      'max_h = (v0 * sin(angle))^2 / (2 * g)',
      'flight_t = 2 * v0 * sin(angle) / g',
    ].join('\n'),
  },
  {
    id: 'circuit',
    labelAr: 'دوائر كهربائية RC',
    labelEn: 'RC Circuit',
    code: [
      '# تحليل دائرة مقاومة ومكثف',
      'V = 12',
      'R = 2200',
      'C = 10e-6',
      'I_max = V / R',
      'tau = R * C',
      'f_cutoff = 1 / (2 * pi * R * C)',
    ].join('\n'),
  },
  {
    id: 'chemistry',
    labelAr: 'كيمياء ومولارية',
    labelEn: 'Chemistry & Gas',
    code: [
      '# قانون الغازات المثالية PV = nRT',
      'n = 2.5',
      'R = 8.31446',
      'T = 300',
      'V = 0.05',
      'P_pa = n * R * T / V',
      'P_atm = P_pa / 101325',
    ].join('\n'),
  },
  {
    id: 'finance',
    labelAr: 'مالية وفائدة مركبة',
    labelEn: 'Compound Growth',
    code: [
      '# استثمار بفائدة مركبة شهرية',
      'principal = 10000',
      'rate = 0.08',
      'years = 10',
      'amount = principal * (1 + rate / 12)^(12 * years)',
      'profit = amount - principal',
    ].join('\n'),
  },
];

interface NotebookPanelProps {
  isAr: boolean;
  angleUnit: AngleUnit;
  onUseValue: (val: string) => void;
}

export const NotebookPanel: React.FC<NotebookPanelProps> = ({ isAr, angleUnit, onUseValue }) => {
  const [text, setText] = useState(() => {
    try {
      return localStorage.getItem(NOTEBOOK_STORAGE_KEY) || TEMPLATES[0].code;
    } catch {
      return TEMPLATES[0].code;
    }
  });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(NOTEBOOK_STORAGE_KEY, text);
    } catch {
      // ignore quota errors
    }
  }, [text]);

  const { rows, definedVars } = useMemo(() => {
    const vars: Record<string, number> = {};
    let ans = 0;
    const lines = text.split('\n');
    const outRows = lines.map((raw, idx) => {
      const line = raw.trim();
      if (!line || line.startsWith('#') || line.startsWith('//')) {
        return { idx, line: raw, kind: 'comment' as const, output: '' };
      }
      const assignMatch = /^([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(.+)$/.exec(line);
      if (assignMatch) {
        const key = assignMatch[1].toLowerCase();
        const rhs = assignMatch[2].trim();
        const res = evaluateExpression(rhs, { angleUnit, ans, vars });
        if (res.ok) {
          vars[key] = res.value;
          ans = res.value;
          return {
            idx,
            line: raw,
            kind: 'ok' as const,
            output: `${assignMatch[1]} = ${formatCalculatorNumber(res.value)}`,
            value: formatCalculatorNumber(res.value),
          };
        }
        return { idx, line: raw, kind: 'err' as const, output: res.error };
      }
      const res = evaluateExpression(line, { angleUnit, ans, vars });
      if (res.ok) {
        ans = res.value;
        return {
          idx,
          line: raw,
          kind: 'ok' as const,
          output: formatCalculatorNumber(res.value),
          value: formatCalculatorNumber(res.value),
        };
      }
      return { idx, line: raw, kind: 'err' as const, output: res.error };
    });
    return { rows: outRows, definedVars: Object.entries(vars) };
  }, [text, angleUnit]);

  const copyAll = () => {
    const combined = rows
      .map((r) => (r.kind === 'comment' ? r.line : `${r.line}  # => ${r.output}`))
      .join('\n');
    void navigator.clipboard?.writeText(combined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  };

  const downloadTxt = () => {
    const combined = rows
      .map((r) => (r.kind === 'comment' ? r.line : `${r.line}  # => ${r.output}`))
      .join('\n');
    const blob = new Blob([combined], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'scientific-notebook.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
        <span>
          {isAr
            ? 'يدعم متغيرات متعددة الأحرف (مثل v0 و max_h)، والتكامل والمشتقات.'
            : 'Supports multi-letter variables (e.g. v0, max_h), integrals & derivatives.'}
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={copyAll}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? (isAr ? 'نُسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}</span>
          </button>
          <button
            type="button"
            onClick={downloadTxt}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isAr ? 'تصدير' : 'Export'}</span>
          </button>
          <button
            type="button"
            onClick={() => setText('')}
            className="inline-flex items-center gap-1 text-rose-500 hover:underline cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{isAr ? 'مسح' : 'Clear'}</span>
          </button>
        </div>
      </div>

      {/* Quick templates */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {TEMPLATES.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            onClick={() => setText(tpl.code)}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap bg-slate-100 dark:bg-zinc-800 hover:bg-sky-500/15 hover:text-sky-600 dark:hover:text-sky-300 transition-colors cursor-pointer"
          >
            {isAr ? tpl.labelAr : tpl.labelEn}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5" dir="ltr">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={12}
          spellCheck={false}
          aria-label={isAr ? 'محرر الدفتر العلمي' : 'Scientific notebook editor'}
          className="w-full p-3 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono-tabular text-xs sm:text-sm leading-6 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
        />
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 p-3 space-y-1 font-mono-tabular text-xs sm:text-sm overflow-y-auto max-h-[320px]">
          {rows.map((row) => (
            <div key={row.idx} className="min-h-6 flex items-center justify-between gap-2">
              <span className="text-[10px] text-slate-400 w-5 shrink-0">{row.idx + 1}</span>
              {row.kind === 'comment' ? (
                <span className="flex-1 text-slate-400 truncate">{row.line || ' '}</span>
              ) : row.kind === 'err' ? (
                <span className="flex-1 text-rose-500 truncate">{row.output}</span>
              ) : (
                <button
                  type="button"
                  onClick={() => row.value && onUseValue(row.value)}
                  className="flex-1 text-right font-semibold text-sky-700 dark:text-sky-300 hover:underline truncate cursor-pointer"
                  title={isAr ? 'إدراج في الحاسبة' : 'Insert into calculator'}
                >
                  = {row.output}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {definedVars.length > 0 && (
        <div className="pt-1 border-t border-slate-200 dark:border-zinc-800 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono-tabular text-slate-600 dark:text-slate-400" dir="ltr">
          <span className="font-bold text-slate-500">{isAr ? 'المتغيرات:' : 'Vars:'}</span>
          {definedVars.map(([k, v]) => (
            <span key={k}>
              <strong className="text-slate-900 dark:text-slate-100">{k}</strong> = {formatCalculatorNumber(v)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
