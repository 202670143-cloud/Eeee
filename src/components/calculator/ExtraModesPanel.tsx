import React, { useMemo, useState } from 'react';
import {
  type AngleUnit,
  formatCalculatorNumber,
} from '../../contract/calculator.ts';
import {
  type BitWidth,
  bitwiseCalc,
  type BitwiseOp,
  complexOps,
  compoundInterest,
  convertBase,
  loanPayment,
  type NumberBase,
  parseInBase,
  percentChange,
  solveCubic,
  solveEquation,
  solveLinearSystem,
  solveQuadraticComplex,
} from '../../contract/calcAdvanced.ts';

interface InsertProps {
  isAr: boolean;
  onInsert: (token: string) => void;
}

// ── BASE-N / PROGRAMMER PANEL ────────────────────────────────────────────

export const BaseNPanel: React.FC<InsertProps> = ({ isAr, onInsert }) => {
  const [bits, setBits] = useState<BitWidth>(32);
  const [inputBase, setInputBase] = useState<NumberBase>(10);
  const [rawA, setRawA] = useState('255');
  const [rawB, setRawB] = useState('15');
  const [bitOp, setBitOp] = useState<BitwiseOp>('AND');

  const valA = useMemo(() => parseInBase(rawA, inputBase) ?? 0, [rawA, inputBase]);
  const valB = useMemo(() => parseInBase(rawB, inputBase) ?? 0, [rawB, inputBase]);
  const convA = useMemo(() => convertBase(valA, bits), [valA, bits]);
  const opResult = useMemo(() => bitwiseCalc(bitOp, valA, valB, bits), [bitOp, valA, valB, bits]);
  const convOp = useMemo(() => convertBase(opResult, bits), [opResult, bits]);

  const invalidA = rawA.trim().length > 0 && parseInBase(rawA, inputBase) === null;
  const invalidB = bitOp !== 'NOT' && rawB.trim().length > 0 && parseInBase(rawB, inputBase) === null;

  return (
    <div className="space-y-3" dir={isAr ? 'rtl' : 'ltr'}>
      {/* Bit width & input base */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {([10, 16, 8, 2] as NumberBase[]).map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => {
                const nextStr =
                  b === 10
                    ? String(convA.dec)
                    : b === 16
                      ? convA.hex
                      : b === 8
                        ? convA.oct
                        : convA.bin;
                setInputBase(b);
                setRawA(nextStr);
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-mono-tabular font-bold cursor-pointer ${
                inputBase === b ? 'bg-sky-600 text-white' : 'bg-slate-200 dark:bg-zinc-800'
              }`}
            >
              {b === 10 ? 'DEC' : b === 16 ? 'HEX' : b === 8 ? 'OCT' : 'BIN'}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          {([8, 16, 32] as BitWidth[]).map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => setBits(w)}
              className={`px-2 py-1 rounded-lg text-[11px] font-mono-tabular font-semibold cursor-pointer ${
                bits === w ? 'bg-amber-500 text-black' : 'bg-slate-100 dark:bg-zinc-800'
              }`}
            >
              {w}-bit
            </button>
          ))}
        </div>
      </div>

      {/* Operand A */}
      <label className="block space-y-1 text-xs">
        <span className="text-slate-500">
          {isAr ? `العدد A (بنظام الأساس ${inputBase}):` : `Value A (base ${inputBase}):`}
        </span>
        <input
          dir="ltr"
          type="text"
          value={rawA}
          onChange={(e) => setRawA(e.target.value.toUpperCase())}
          className={`w-full px-3 py-2 rounded-xl border bg-white dark:bg-zinc-900 font-mono-tabular text-base font-bold ${
            invalidA ? 'border-rose-500' : 'border-slate-300 dark:border-zinc-700'
          }`}
        />
      </label>

      {/* Live Conversions Table */}
      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 divide-y divide-slate-200 dark:divide-zinc-800 text-xs font-mono-tabular" dir="ltr">
        {[
          { label: 'HEX', value: convA.hex, ins: String(convA.dec) },
          { label: 'DEC', value: `${convA.dec}${convA.dec < 0 ? `  (U: ${convA.unsignedDec})` : ''}`, ins: String(convA.dec) },
          { label: 'OCT', value: convA.oct, ins: String(convA.dec) },
          { label: 'BIN', value: convA.binGrouped, ins: String(convA.dec) },
        ].map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-3 px-3 py-2">
            <span className="text-[11px] font-bold text-slate-500 w-10 shrink-0">{row.label}</span>
            <span className="flex-1 text-right font-semibold break-all">{row.value}</span>
            <button
              type="button"
              onClick={() => onInsert(row.ins)}
              className="text-[10px] font-sans text-sky-600 dark:text-sky-400 hover:underline shrink-0 cursor-pointer"
            >
              {isAr ? 'إدراج' : 'Use'}
            </button>
          </div>
        ))}
      </div>

      {/* Bitwise Lab */}
      <div className="pt-2 border-t border-slate-200 dark:border-zinc-800 space-y-2.5">
        <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
          {isAr ? 'العمليات المنطقية على البتات (Bitwise)' : 'Bitwise Logic Lab'}
        </div>
        <div className="flex flex-wrap gap-1.5" dir="ltr">
          {(['AND', 'OR', 'XOR', 'NAND', 'NOR', 'NOT', 'SHL', 'SHR'] as BitwiseOp[]).map((op) => (
            <button
              key={op}
              type="button"
              onClick={() => setBitOp(op)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-mono-tabular font-bold cursor-pointer ${
                bitOp === op ? 'bg-amber-500 text-black' : 'bg-slate-200 dark:bg-zinc-800'
              }`}
            >
              {op}
            </button>
          ))}
        </div>
        {bitOp !== 'NOT' && (
          <label className="block space-y-1 text-xs">
            <span className="text-slate-500">
              {bitOp === 'SHL' || bitOp === 'SHR'
                ? isAr
                  ? 'مقدار الإزاحة (B):'
                  : 'Shift count (B):'
                : isAr
                  ? `العدد B (بنظام الأساس ${inputBase}):`
                  : `Value B (base ${inputBase}):`}
            </span>
            <input
              dir="ltr"
              type="text"
              value={rawB}
              onChange={(e) => setRawB(e.target.value.toUpperCase())}
              className={`w-full px-3 py-1.5 rounded-xl border bg-white dark:bg-zinc-900 font-mono-tabular text-sm ${
                invalidB ? 'border-rose-500' : 'border-slate-300 dark:border-zinc-700'
              }`}
            />
          </label>
        )}
        <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2.5 space-y-1 font-mono-tabular text-xs" dir="ltr">
          <div className="flex items-center justify-between">
            <span className="text-slate-600 dark:text-slate-300">
              {bitOp === 'NOT' ? `~A` : `A ${bitOp} B`}
            </span>
            <button
              type="button"
              onClick={() => onInsert(String(convOp.dec))}
              className="text-sm font-bold text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
            >
              DEC: {convOp.dec} · HEX: {convOp.hex}
            </button>
          </div>
          <div className="text-[11px] text-slate-600 dark:text-slate-400 break-all">
            BIN: {convOp.binGrouped}
          </div>
        </div>
      </div>
    </div>
  );
};

// ── EQUATIONS & LINEAR SYSTEMS PANEL ─────────────────────────────────────

export const EquationSystemsPanel: React.FC<
  InsertProps & { angleUnit: AngleUnit; initialExpr?: string }
> = ({ isAr, angleUnit, initialExpr, onInsert }) => {
  const [tab, setTab] = useState<'quad' | 'cubic' | 'sys2' | 'sys3' | 'numeric'>('quad');

  // Quadratic ax² + bx + c = 0
  const [qa, setQa] = useState('1');
  const [qb, setQb] = useState('-5');
  const [qc, setQc] = useState('6');

  // Cubic ax³ + bx² + cx + d = 0
  const [ca, setCa] = useState('1');
  const [cb, setCb] = useState('-6');
  const [cc, setCc] = useState('11');
  const [cd, setCd] = useState('-6');

  // 2x2 and 3x3 linear systems
  const [sys2, setSys2] = useState([
    [2, 1, 5],
    [1, -1, 1],
  ]);
  const [sys3, setSys3] = useState([
    [2, 1, -1, 8],
    [-3, -1, 2, -11],
    [-2, 1, 2, -3],
  ]);

  // Numerical solver
  const [eq, setEq] = useState(
    initialExpr && /[xX]/.test(initialExpr) ? initialExpr : 'cos(x) - x = 0'
  );
  const [guess, setGuess] = useState('0.7');
  const [numRes, setNumRes] = useState<ReturnType<typeof solveEquation> | null>(null);

  const quadRes = useMemo(() => {
    try {
      return { ok: true as const, data: solveQuadraticComplex(Number(qa), Number(qb), Number(qc)) };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : 'Error' };
    }
  }, [qa, qb, qc]);

  const cubicRes = useMemo(() => {
    try {
      return { ok: true as const, roots: solveCubic(Number(ca), Number(cb), Number(cc), Number(cd)) };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : 'Error' };
    }
  }, [ca, cb, cc, cd]);

  const sysRes = useMemo(() => {
    try {
      const m = tab === 'sys2' ? sys2 : sys3;
      const n = m.length;
      return {
        ok: true as const,
        data: solveLinearSystem(
          m.map((r) => r.slice(0, n)),
          m.map((r) => r[n])
        ),
      };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : 'Error' };
    }
  }, [tab, sys2, sys3]);

  const inputCls =
    'w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono-tabular text-sm text-center';

  return (
    <div className="space-y-3" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'quad', l: isAr ? 'تربيعية (ax²+bx+c)' : 'Quadratic' },
          { id: 'cubic', l: isAr ? 'تكعيبية' : 'Cubic' },
          { id: 'sys2', l: isAr ? 'نظام 2×2' : 'System 2×2' },
          { id: 'sys3', l: isAr ? 'نظام 3×3' : 'System 3×3' },
          { id: 'numeric', l: isAr ? 'عددي SOLVE' : 'Numerical' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === t.id ? 'bg-sky-600 text-white' : 'bg-slate-200 dark:bg-zinc-800'
            }`}
          >
            {t.l}
          </button>
        ))}
      </div>

      {tab === 'quad' && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2 text-xs" dir="ltr">
            <label className="space-y-1"><span className="text-slate-500">a (x²)</span><input type="number" step="any" value={qa} onChange={(e) => setQa(e.target.value)} className={inputCls} /></label>
            <label className="space-y-1"><span className="text-slate-500">b (x)</span><input type="number" step="any" value={qb} onChange={(e) => setQb(e.target.value)} className={inputCls} /></label>
            <label className="space-y-1"><span className="text-slate-500">c</span><input type="number" step="any" value={qc} onChange={(e) => setQc(e.target.value)} className={inputCls} /></label>
          </div>
          {quadRes.ok ? (
            <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 p-3 space-y-2">
              <div className="flex flex-wrap items-center gap-3 font-mono-tabular text-base font-bold" dir="ltr">
                {quadRes.data.roots.map((r, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => r.im === 0 && onInsert(formatCalculatorNumber(r.re))}
                    className="text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
                  >
                    x{idx + 1} = {complexOps.format(r)}
                  </button>
                ))}
              </div>
              {quadRes.data.vertex && (
                <div className="text-xs font-mono-tabular text-slate-600 dark:text-slate-400" dir="ltr">
                  Vertex: ({formatCalculatorNumber(quadRes.data.vertex.x)}, {formatCalculatorNumber(quadRes.data.vertex.y)}) · Δ = {formatCalculatorNumber(quadRes.data.discriminant)}
                </div>
              )}
              <div className="pt-2 border-t border-slate-200 dark:border-zinc-800 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                {quadRes.data.stepsAr.map((st, i) => (
                  <div key={i} className="font-mono-tabular">{st}</div>
                ))}
              </div>
            </div>
          ) : (
            <div className="text-xs text-rose-500">{quadRes.error}</div>
          )}
        </div>
      )}

      {tab === 'cubic' && (
        <div className="space-y-3">
          <div className="grid grid-cols-4 gap-2 text-xs" dir="ltr">
            <label className="space-y-1"><span className="text-slate-500">a (x³)</span><input type="number" step="any" value={ca} onChange={(e) => setCa(e.target.value)} className={inputCls} /></label>
            <label className="space-y-1"><span className="text-slate-500">b (x²)</span><input type="number" step="any" value={cb} onChange={(e) => setCb(e.target.value)} className={inputCls} /></label>
            <label className="space-y-1"><span className="text-slate-500">c (x)</span><input type="number" step="any" value={cc} onChange={(e) => setCc(e.target.value)} className={inputCls} /></label>
            <label className="space-y-1"><span className="text-slate-500">d</span><input type="number" step="any" value={cd} onChange={(e) => setCd(e.target.value)} className={inputCls} /></label>
          </div>
          {cubicRes.ok ? (
            <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 p-3 flex flex-wrap gap-4 font-mono-tabular text-base font-bold" dir="ltr">
              {cubicRes.roots.map((r, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => Math.abs(r.im) < 1e-10 && onInsert(formatCalculatorNumber(r.re))}
                  className="text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
                >
                  x{idx + 1} = {complexOps.format(r)}
                </button>
              ))}
            </div>
          ) : (
            <div className="text-xs text-rose-500">{cubicRes.error}</div>
          )}
        </div>
      )}

      {(tab === 'sys2' || tab === 'sys3') && (
        <div className="space-y-3">
          <div className="space-y-1.5" dir="ltr">
            {(tab === 'sys2' ? sys2 : sys3).map((row, ri) => (
              <div
                key={ri}
                className="grid gap-1.5 items-center"
                style={{ gridTemplateColumns: `repeat(${row.length}, minmax(0, 1fr))` }}
              >
                {row.map((cell, ci) => (
                  <label key={ci} className="space-y-0.5 text-[10px] text-slate-500">
                    {ri === 0 && (
                      <span className="block text-center font-mono-tabular">
                        {ci === row.length - 1 ? '= d' : ['x', 'y', 'z'][ci]}
                      </span>
                    )}
                    <input
                      type="number"
                      step="any"
                      value={cell}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        const setter = tab === 'sys2' ? setSys2 : setSys3;
                        setter((prev) =>
                          prev.map((r, rIdx) =>
                            rIdx === ri
                              ? r.map((v, cIdx) => (cIdx === ci ? (Number.isFinite(val) ? val : 0) : v))
                              : r
                          )
                        );
                      }}
                      className={inputCls}
                    />
                  </label>
                ))}
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 p-3">
            {!sysRes.ok ? (
              <div className="text-xs text-rose-500">{sysRes.error}</div>
            ) : sysRes.data.status === 'none' ? (
              <div className="text-xs font-bold text-rose-600 dark:text-rose-400">
                {isAr ? 'النظام غير متسق (لا يوجد حل)' : 'Inconsistent system (no solution)'}
              </div>
            ) : sysRes.data.status === 'infinite' ? (
              <div className="text-xs font-bold text-amber-600 dark:text-amber-400">
                {isAr ? 'يوجد عدد لا نهائي من الحلول' : 'Infinite solutions'}
              </div>
            ) : (
              <div className="flex flex-wrap gap-4 font-mono-tabular text-base font-bold" dir="ltr">
                {sysRes.data.solution?.map((val, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onInsert(formatCalculatorNumber(val))}
                    className="text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
                  >
                    {['x', 'y', 'z'][idx]} = {formatCalculatorNumber(val)}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'numeric' && (
        <div className="space-y-3">
          <label className="block space-y-1 text-xs">
            <span className="text-slate-500">{isAr ? 'المعادلة بدلالة x:' : 'Equation in x:'}</span>
            <input
              dir="ltr"
              type="text"
              value={eq}
              onChange={(e) => setEq(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono-tabular text-sm"
            />
          </label>
          <div className="flex items-end gap-2">
            <label className="space-y-1 text-xs flex-1">
              <span className="text-slate-500">{isAr ? 'قيمة ابتدائية (x₀):' : 'Initial guess (x₀):'}</span>
              <input
                dir="ltr"
                type="number"
                step="any"
                value={guess}
                onChange={(e) => setGuess(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono-tabular text-sm"
              />
            </label>
            <button
              type="button"
              onClick={() => setNumRes(solveEquation(eq, Number(guess) || 0, 'x', { angleUnit }))}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-black font-bold text-sm cursor-pointer"
            >
              SOLVE
            </button>
          </div>
          {numRes && (
            <div className={`p-3 rounded-xl border text-xs ${numRes.ok ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-rose-500/40 bg-rose-500/10'}`}>
              {numRes.ok ? (
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-slate-500">{isAr ? `تم الحل خلال ${numRes.iterations} خطوة` : `Solved in ${numRes.iterations} iterations`}</div>
                    <div dir="ltr" className="text-xl font-bold font-mono-tabular">x = {formatCalculatorNumber(numRes.root)}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onInsert(formatCalculatorNumber(numRes.root))}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-medium cursor-pointer"
                  >
                    {isAr ? 'إدراج' : 'Insert'}
                  </button>
                </div>
              ) : (
                <span className="text-rose-600 dark:text-rose-300 font-medium">{numRes.error}</span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ── FINANCE, LOAN & PERCENTAGE PANEL ─────────────────────────────────────

export const FinancePanel: React.FC<InsertProps> = ({ isAr, onInsert }) => {
  const [tab, setTab] = useState<'compound' | 'loan' | 'percent'>('compound');

  // Compound interest
  const [principal, setPrincipal] = useState('10000');
  const [rate, setRate] = useState('8');
  const [years, setYears] = useState('10');
  const [contrib, setContrib] = useState('200');
  const [freq, setFreq] = useState('12');

  // Loan EMI
  const [loanAmt, setLoanAmt] = useState('100000');
  const [loanRate, setLoanRate] = useState('5.5');
  const [loanYears, setLoanYears] = useState('5');

  // Percent tools
  const [pOld, setPOld] = useState('250');
  const [pNew, setPNew] = useState('310');
  const [discPrice, setDiscPrice] = useState('500');
  const [discPct, setDiscPct] = useState('20');
  const [vatPct, setVatPct] = useState('15');

  const compRes = useMemo(
    () =>
      compoundInterest(
        Number(principal) || 0,
        Number(rate) || 0,
        Number(years) || 0,
        Number(freq) || 12,
        Number(contrib) || 0
      ),
    [principal, rate, years, freq, contrib]
  );

  const loanRes = useMemo(
    () => loanPayment(Number(loanAmt) || 0, Number(loanRate) || 0, Number(loanYears) || 1),
    [loanAmt, loanRate, loanYears]
  );

  const pctRes = useMemo(() => percentChange(Number(pOld) || 0, Number(pNew) || 0), [pOld, pNew]);

  const priceAfterDisc = (Number(discPrice) || 0) * (1 - (Number(discPct) || 0) / 100);
  const priceWithVat = priceAfterDisc * (1 + (Number(vatPct) || 0) / 100);

  const inputCls =
    'w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono-tabular text-sm';

  const principalShare =
    compRes.finalAmount > 0 ? Math.min(100, (compRes.totalContributed / compRes.finalAmount) * 100) : 100;
  const loanPrincipalShare =
    loanRes.totalPaid > 0 ? Math.min(100, ((Number(loanAmt) || 0) / loanRes.totalPaid) * 100) : 100;

  return (
    <div className="space-y-3" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'compound', l: isAr ? 'الفائدة المركبة' : 'Compound Growth' },
          { id: 'loan', l: isAr ? 'الأقساط والقروض (EMI)' : 'Loan / EMI' },
          { id: 'percent', l: isAr ? 'النسب والخصم والضريبة' : '% / Discount / VAT' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === t.id ? 'bg-sky-600 text-white' : 'bg-slate-200 dark:bg-zinc-800'
            }`}
          >
            {t.l}
          </button>
        ))}
      </div>

      {tab === 'compound' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
            <label className="space-y-1"><span className="text-slate-500">{isAr ? 'رأس المال' : 'Principal'}</span><input dir="ltr" type="number" value={principal} onChange={(e) => setPrincipal(e.target.value)} className={inputCls} /></label>
            <label className="space-y-1"><span className="text-slate-500">{isAr ? 'العائد السنوي %' : 'Rate %'}</span><input dir="ltr" type="number" step="0.1" value={rate} onChange={(e) => setRate(e.target.value)} className={inputCls} /></label>
            <label className="space-y-1"><span className="text-slate-500">{isAr ? 'السنوات' : 'Years'}</span><input dir="ltr" type="number" step="0.5" value={years} onChange={(e) => setYears(e.target.value)} className={inputCls} /></label>
            <label className="space-y-1"><span className="text-slate-500">{isAr ? 'إضافة شهرية' : 'Monthly Add'}</span><input dir="ltr" type="number" value={contrib} onChange={(e) => setContrib(e.target.value)} className={inputCls} /></label>
            <label className="space-y-1 col-span-2 sm:col-span-2">
              <span className="text-slate-500">{isAr ? 'تكرار التركيب سنويًا' : 'Compounding'}</span>
              <select value={freq} onChange={(e) => setFreq(e.target.value)} className={inputCls}>
                <option value="1">{isAr ? 'سنوي (1)' : 'Annually (1)'}</option>
                <option value="4">{isAr ? 'ربع سنوي (4)' : 'Quarterly (4)'}</option>
                <option value="12">{isAr ? 'شهري (12)' : 'Monthly (12)'}</option>
                <option value="365">{isAr ? 'يومي (365)' : 'Daily (365)'}</option>
              </select>
            </label>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 p-3 space-y-2.5">
            <div className="grid grid-cols-3 gap-2 text-xs font-mono-tabular">
              <div>
                <div className="text-[10px] text-slate-500 font-sans">{isAr ? 'القيمة النهائية' : 'Final Value'}</div>
                <button type="button" onClick={() => onInsert(compRes.finalAmount.toFixed(2))} className="text-base font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer">
                  {compRes.finalAmount.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                </button>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 font-sans">{isAr ? 'إجمالي المودَع' : 'Contributed'}</div>
                <div className="text-sm font-bold">{compRes.totalContributed.toLocaleString('en-US', { maximumFractionDigits: 2 })}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 font-sans">{isAr ? 'الأرباح المركبة' : 'Interest Earned'}</div>
                <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400">{compRes.totalInterest.toLocaleString('en-US', { maximumFractionDigits: 2 })}</div>
              </div>
            </div>
            <div className="h-2 rounded-full bg-emerald-500/70 overflow-hidden">
              <div className="h-full bg-sky-600" style={{ width: `${principalShare}%` }} />
            </div>
          </div>
        </div>
      )}

      {tab === 'loan' && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2 text-xs">
            <label className="space-y-1"><span className="text-slate-500">{isAr ? 'مبلغ القرض' : 'Loan Amount'}</span><input dir="ltr" type="number" value={loanAmt} onChange={(e) => setLoanAmt(e.target.value)} className={inputCls} /></label>
            <label className="space-y-1"><span className="text-slate-500">{isAr ? 'الفائدة السنوية %' : 'APR %'}</span><input dir="ltr" type="number" step="0.1" value={loanRate} onChange={(e) => setLoanRate(e.target.value)} className={inputCls} /></label>
            <label className="space-y-1"><span className="text-slate-500">{isAr ? 'المدة (سنوات)' : 'Years'}</span><input dir="ltr" type="number" step="0.5" value={loanYears} onChange={(e) => setLoanYears(e.target.value)} className={inputCls} /></label>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 p-3 space-y-2.5">
            <div className="grid grid-cols-3 gap-2 text-xs font-mono-tabular">
              <div>
                <div className="text-[10px] text-slate-500 font-sans">{isAr ? 'القسط الشهري' : 'Monthly EMI'}</div>
                <button type="button" onClick={() => onInsert(loanRes.payment.toFixed(2))} className="text-base font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer">
                  {loanRes.payment.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                </button>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 font-sans">{isAr ? 'إجمالي المدفوع' : 'Total Paid'}</div>
                <div className="text-sm font-bold">{loanRes.totalPaid.toLocaleString('en-US', { maximumFractionDigits: 2 })}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 font-sans">{isAr ? 'إجمالي الفائدة' : 'Total Interest'}</div>
                <div className="text-sm font-bold text-rose-600 dark:text-rose-400">{loanRes.totalInterest.toLocaleString('en-US', { maximumFractionDigits: 2 })}</div>
              </div>
            </div>
            <div className="h-2 rounded-full bg-rose-500/70 overflow-hidden">
              <div className="h-full bg-sky-600" style={{ width: `${loanPrincipalShare}%` }} />
            </div>
          </div>
        </div>
      )}

      {tab === 'percent' && (
        <div className="space-y-3">
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 p-3 space-y-2">
            <div className="text-xs font-bold">{isAr ? 'نسبة التغير بين قيمتين' : 'Percentage Change'}</div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="space-y-1"><span className="text-slate-500">{isAr ? 'القيمة القديمة' : 'Original'}</span><input dir="ltr" type="number" value={pOld} onChange={(e) => setPOld(e.target.value)} className={inputCls} /></label>
              <label className="space-y-1"><span className="text-slate-500">{isAr ? 'القيمة الجديدة' : 'New'}</span><input dir="ltr" type="number" value={pNew} onChange={(e) => setPNew(e.target.value)} className={inputCls} /></label>
            </div>
            <div dir="ltr" className="text-sm font-mono-tabular font-bold flex items-center justify-between pt-1">
              <span className={pctRes.pct >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                {pctRes.pct >= 0 ? '+' : ''}{formatCalculatorNumber(pctRes.pct)}%
              </span>
              <span className="text-slate-500">Δ = {formatCalculatorNumber(pctRes.diff)}</span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 p-3 space-y-2">
            <div className="text-xs font-bold">{isAr ? 'الخصم وضريبة القيمة المضافة' : 'Discount & VAT'}</div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <label className="space-y-1"><span className="text-slate-500">{isAr ? 'السعر' : 'Price'}</span><input dir="ltr" type="number" value={discPrice} onChange={(e) => setDiscPrice(e.target.value)} className={inputCls} /></label>
              <label className="space-y-1"><span className="text-slate-500">{isAr ? 'خصم %' : 'Discount %'}</span><input dir="ltr" type="number" value={discPct} onChange={(e) => setDiscPct(e.target.value)} className={inputCls} /></label>
              <label className="space-y-1"><span className="text-slate-500">{isAr ? 'ضريبة %' : 'VAT %'}</span><input dir="ltr" type="number" value={vatPct} onChange={(e) => setVatPct(e.target.value)} className={inputCls} /></label>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1 text-xs font-mono-tabular">
              <div className="px-2.5 py-2 rounded-lg bg-slate-100 dark:bg-zinc-900">
                <div className="text-[10px] text-slate-500 font-sans">{isAr ? 'بعد الخصم' : 'After discount'}</div>
                <button type="button" onClick={() => onInsert(priceAfterDisc.toFixed(2))} className="font-bold text-sm hover:underline cursor-pointer">
                  {priceAfterDisc.toFixed(2)}
                </button>
              </div>
              <div className="px-2.5 py-2 rounded-lg bg-sky-500/10 border border-sky-500/30">
                <div className="text-[10px] text-slate-500 font-sans">{isAr ? 'شامل الضريبة' : 'Final with VAT'}</div>
                <button type="button" onClick={() => onInsert(priceWithVat.toFixed(2))} className="font-bold text-sm text-sky-700 dark:text-sky-300 hover:underline cursor-pointer">
                  {priceWithVat.toFixed(2)}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
