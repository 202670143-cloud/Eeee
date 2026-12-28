import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Check, Copy, RotateCcw, Search } from 'lucide-react';
import { formatCalculatorNumber } from '../../contract/calculator.ts';
import { type CurrencyRate, DEFAULT_CURRENCY_RATES, UNIT_CATEGORIES } from './calcData.ts';

interface UnitConverterProps {
  isAr: boolean;
  onUseValue: (val: string) => void;
}

export const UnitConverterPanel: React.FC<UnitConverterProps> = ({ isAr, onUseValue }) => {
  const [catId, setCatId] = useState(UNIT_CATEGORIES[0].id);
  const [search, setSearch] = useState('');
  const category = useMemo(
    () => UNIT_CATEGORIES.find((c) => c.id === catId) ?? UNIT_CATEGORIES[0],
    [catId]
  );
  const [fromId, setFromId] = useState(category.units[0].id);
  const [toId, setToId] = useState(category.units[1].id);
  const [amount, setAmount] = useState('1');
  const [copied, setCopied] = useState(false);

  const fromUnit = category.units.find((u) => u.id === fromId) ?? category.units[0];
  const toUnit = category.units.find((u) => u.id === toId) ?? category.units[1] ?? category.units[0];

  const numericVal = Number(amount);
  const converted = useMemo(() => {
    if (!Number.isFinite(numericVal)) return null;
    return toUnit.fromBase(fromUnit.toBase(numericVal));
  }, [numericVal, fromUnit, toUnit]);

  const allConversions = useMemo(() => {
    if (!Number.isFinite(numericVal)) return [];
    const base = fromUnit.toBase(numericVal);
    return category.units.map((u) => ({
      unit: u,
      value: formatCalculatorNumber(u.fromBase(base)),
    }));
  }, [numericVal, fromUnit, category]);

  const resultStr = converted !== null ? formatCalculatorNumber(converted) : '—';

  const handleCategoryChange = (nextId: string) => {
    setCatId(nextId);
    const nextCat = UNIT_CATEGORIES.find((c) => c.id === nextId);
    if (nextCat) {
      setFromId(nextCat.units[0].id);
      setToId(nextCat.units[1]?.id ?? nextCat.units[0].id);
    }
  };

  const searchMatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    const hits: Array<{ catId: string; catLabel: string; unitId: string; label: string; symbol: string }> = [];
    for (const c of UNIT_CATEGORIES) {
      for (const u of c.units) {
        if (`${c.labelAr} ${c.labelEn} ${u.labelAr} ${u.labelEn} ${u.symbol}`.toLowerCase().includes(q)) {
          hits.push({
            catId: c.id,
            catLabel: isAr ? c.labelAr : c.labelEn,
            unitId: u.id,
            label: isAr ? u.labelAr : u.labelEn,
            symbol: u.symbol,
          });
        }
      }
    }
    return hits.slice(0, 12);
  }, [search, isAr]);

  return (
    <div className="space-y-3" dir={isAr ? 'rtl' : 'ltr'}>
      {/* Global unit search */}
      <div className="relative">
        <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 text-slate-400 pointer-events-none" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={isAr ? 'ابحث عن أي وحدة (مثل: بار، ميل، كلفن، جول)...' : 'Search any unit (e.g. bar, mile, kelvin)...'}
          className="w-full h-9 ps-9 pe-3 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs"
        />
        {searchMatches.length > 0 && (
          <div className="absolute z-20 mt-1 w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-lg max-h-52 overflow-y-auto divide-y divide-slate-100 dark:divide-zinc-800">
            {searchMatches.map((m) => (
              <button
                key={`${m.catId}-${m.unitId}`}
                type="button"
                onClick={() => {
                  const nextCat = UNIT_CATEGORIES.find((c) => c.id === m.catId);
                  setCatId(m.catId);
                  setFromId(m.unitId);
                  if (nextCat) {
                    const other = nextCat.units.find((u) => u.id !== m.unitId) ?? nextCat.units[0];
                    setToId(other.id);
                  }
                  setSearch('');
                }}
                className="w-full flex items-center justify-between px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <span>{m.label} ({m.symbol})</span>
                <span className="text-[10px] text-slate-500">{m.catLabel}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Category tabs */}
      <div className="flex flex-wrap gap-1.5">
        {UNIT_CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => handleCategoryChange(c.id)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
              c.id === catId
                ? 'bg-sky-600 text-white'
                : 'bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-zinc-700'
            }`}
          >
            {isAr ? c.labelAr : c.labelEn}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-2.5 items-end">
        <label className="space-y-1 text-xs">
          <span className="text-slate-500">{isAr ? 'من' : 'From'}</span>
          <select
            value={fromUnit.id}
            onChange={(e) => setFromId(e.target.value)}
            className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm"
          >
            {category.units.map((u) => (
              <option key={u.id} value={u.id}>
                {isAr ? `${u.labelAr} (${u.symbol})` : `${u.labelEn} (${u.symbol})`}
              </option>
            ))}
          </select>
          <input
            dir="ltr"
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono-tabular text-base font-bold"
          />
        </label>

        <button
          type="button"
          onClick={() => {
            const tmp = fromUnit.id;
            setFromId(toUnit.id);
            setToId(tmp);
          }}
          className="h-10 w-10 mx-auto rounded-full bg-slate-200 dark:bg-zinc-800 flex items-center justify-center hover:bg-sky-600 hover:text-white transition-colors cursor-pointer"
          title={isAr ? 'تبديل' : 'Swap'}
        >
          <ArrowLeftRight className="w-4 h-4" />
        </button>

        <label className="space-y-1 text-xs">
          <span className="text-slate-500">{isAr ? 'إلى' : 'To'}</span>
          <select
            value={toUnit.id}
            onChange={(e) => setToId(e.target.value)}
            className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm"
          >
            {category.units.map((u) => (
              <option key={u.id} value={u.id}>
                {isAr ? `${u.labelAr} (${u.symbol})` : `${u.labelEn} (${u.symbol})`}
              </option>
            ))}
          </select>
          <div
            dir="ltr"
            className="w-full px-3 py-2 rounded-xl border border-sky-500/40 bg-sky-500/10 font-mono-tabular text-base font-bold text-sky-900 dark:text-sky-200 truncate"
          >
            {resultStr} {toUnit.symbol}
          </div>
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            if (converted !== null) onUseValue(formatCalculatorNumber(converted));
          }}
          className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-medium cursor-pointer"
        >
          {isAr ? 'إدراج النتيجة في الحاسبة' : 'Insert into calculator'}
        </button>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(`${amount} ${fromUnit.symbol} = ${resultStr} ${toUnit.symbol}`);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1200);
          }}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 text-xs cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}</span>
        </button>
      </div>

      {/* All units simultaneous readout */}
      <div className="pt-2 border-t border-slate-200 dark:border-zinc-800 space-y-1.5">
        <div className="text-[11px] font-bold text-slate-500">
          {isAr ? 'جميع التحويلات المتزامنة في الفئة:' : 'All equivalent units:'}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto">
          {allConversions.map(({ unit, value }) => (
            <button
              key={unit.id}
              type="button"
              onClick={() => onUseValue(value)}
              className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer text-start ${
                unit.id === toUnit.id
                  ? 'border-sky-500/50 bg-sky-500/10'
                  : 'border-slate-200 dark:border-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-800'
              }`}
            >
              <span className="truncate">{isAr ? unit.labelAr : unit.labelEn}</span>
              <span dir="ltr" className="font-mono-tabular font-bold shrink-0">
                {value} {unit.symbol}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

const CURRENCY_STORAGE_KEY = 'smax_calc_currency_rates_v1';

function loadCurrencyRates(): CurrencyRate[] {
  try {
    const raw = localStorage.getItem(CURRENCY_STORAGE_KEY);
    if (!raw) return DEFAULT_CURRENCY_RATES;
    const map = JSON.parse(raw) as Record<string, number>;
    return DEFAULT_CURRENCY_RATES.map((r) => ({
      ...r,
      perUsd: Number.isFinite(map[r.code]) && map[r.code] > 0 ? map[r.code] : r.perUsd,
    }));
  } catch {
    return DEFAULT_CURRENCY_RATES;
  }
}

export const CurrencyConverterPanel: React.FC<UnitConverterProps> = ({ isAr, onUseValue }) => {
  const [rates, setRates] = useState<CurrencyRate[]>(() => loadCurrencyRates());
  const [fromCode, setFromCode] = useState('USD');
  const [toCode, setToCode] = useState('SAR');
  const [amount, setAmount] = useState('100');
  const [editingRates, setEditingRates] = useState(false);

  const from = rates.find((r) => r.code === fromCode) ?? rates[0];
  const to = rates.find((r) => r.code === toCode) ?? rates[3];
  const numericVal = Number(amount);
  const converted =
    Number.isFinite(numericVal) && from.perUsd > 0 ? (numericVal / from.perUsd) * to.perUsd : null;

  const updateRate = (code: string, val: number) => {
    if (!Number.isFinite(val) || val <= 0) return;
    const next = rates.map((r) => (r.code === code ? { ...r, perUsd: val } : r));
    setRates(next);
    try {
      const map: Record<string, number> = {};
      for (const r of next) map[r.code] = r.perUsd;
      localStorage.setItem(CURRENCY_STORAGE_KEY, JSON.stringify(map));
    } catch {
      // ignore storage errors
    }
  };

  const resetRates = () => {
    setRates(DEFAULT_CURRENCY_RATES);
    try {
      localStorage.removeItem(CURRENCY_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-3" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200">
        {isAr
          ? 'أسعار مرجعية تعمل دون إنترنت وقابلة للتعديل يدويًا. ليست أسعار صرف لحظية.'
          : 'Offline editable reference rates. Not live market rates.'}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-2.5 items-end">
        <label className="space-y-1 text-xs">
          <span className="text-slate-500">{isAr ? 'من' : 'From'}</span>
          <select
            value={from.code}
            onChange={(e) => setFromCode(e.target.value)}
            className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm"
          >
            {rates.map((r) => (
              <option key={r.code} value={r.code}>
                {r.code} — {isAr ? r.nameAr : r.nameEn}
              </option>
            ))}
          </select>
          <input
            dir="ltr"
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono-tabular text-base font-bold"
          />
        </label>

        <button
          type="button"
          onClick={() => {
            setFromCode(to.code);
            setToCode(from.code);
          }}
          className="h-10 w-10 mx-auto rounded-full bg-slate-200 dark:bg-zinc-800 flex items-center justify-center hover:bg-sky-600 hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeftRight className="w-4 h-4" />
        </button>

        <label className="space-y-1 text-xs">
          <span className="text-slate-500">{isAr ? 'إلى' : 'To'}</span>
          <select
            value={to.code}
            onChange={(e) => setToCode(e.target.value)}
            className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm"
          >
            {rates.map((r) => (
              <option key={r.code} value={r.code}>
                {r.code} — {isAr ? r.nameAr : r.nameEn}
              </option>
            ))}
          </select>
          <div
            dir="ltr"
            className="w-full px-3 py-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 font-mono-tabular text-base font-bold text-emerald-900 dark:text-emerald-200 truncate"
          >
            {converted !== null ? formatCalculatorNumber(converted) : '—'} {to.code}
          </div>
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            if (converted !== null) onUseValue(formatCalculatorNumber(converted));
          }}
          className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-medium cursor-pointer"
        >
          {isAr ? 'إدراج في الحاسبة' : 'Insert'}
        </button>
        <button
          type="button"
          onClick={() => setEditingRates((v) => !v)}
          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 text-xs cursor-pointer"
        >
          {editingRates ? (isAr ? 'إغلاق الأسعار' : 'Hide rates') : isAr ? 'تعديل الأسعار المرجعية' : 'Edit rates'}
        </button>
        {editingRates && (
          <button
            type="button"
            onClick={resetRates}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 text-xs cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isAr ? 'استعادة الافتراضي' : 'Reset'}</span>
          </button>
        )}
      </div>

      {editingRates && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
          {rates.filter((r) => r.code !== 'USD').map((r) => (
            <label
              key={r.code}
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 text-xs"
            >
              <span className="truncate">
                <span className="font-mono-tabular font-bold">{r.code}</span> · {isAr ? r.nameAr : r.nameEn}
              </span>
              <input
                dir="ltr"
                type="number"
                step="any"
                value={r.perUsd}
                onChange={(e) => updateRate(r.code, Number(e.target.value))}
                className="w-24 px-2 py-1 rounded border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono-tabular text-right"
              />
            </label>
          ))}
        </div>
      )}
    </div>
  );
};
