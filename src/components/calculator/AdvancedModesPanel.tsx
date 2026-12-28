import React, { useMemo, useState } from 'react';
import {
  type AngleUnit,
  formatCalculatorNumber,
} from '../../contract/calculator.ts';
import {
  complexOps,
  computeStats,
  distributions,
  histogramBins,
  linearRegression,
  type Matrix,
  matrixOps,
  PHYSICAL_CONSTANTS,
  SI_PREFIXES,
  solveEquation,
  type Vec3,
  vectorOps,
} from '../../contract/calcAdvanced.ts';

interface InsertProps {
  isAr: boolean;
  onInsert: (token: string) => void;
}

// ── MATRIX PANEL (2×2, 3×3, 4×4) ─────────────────────────────────────────

export const MatrixPanel: React.FC<InsertProps> = ({ isAr, onInsert }) => {
  const [size, setSize] = useState<2 | 3 | 4>(3);
  const [op, setOp] = useState<
    'detA' | 'invA' | 'transA' | 'traceA' | 'rrefA' | 'rankA' | 'eigenA' | 'powA' | 'scalarA' | 'add' | 'sub' | 'mul'
  >('detA');
  const [scalarK, setScalarK] = useState('2');
  const [powerN, setPowerN] = useState('2');
  const [matA, setMatA] = useState<number[][]>([
    [2, 1, 0, 0],
    [1, 3, 1, 0],
    [0, 1, 2, 1],
    [0, 0, 1, 2],
  ]);
  const [matB, setMatB] = useState<number[][]>([
    [1, 0, 2, 0],
    [0, 2, 1, 0],
    [1, 1, 0, 1],
    [0, 0, 1, 1],
  ]);

  const sliceM = (m: number[][]): Matrix => m.slice(0, size).map((r) => r.slice(0, size));

  const output = useMemo(() => {
    try {
      const A = sliceM(matA);
      const B = sliceM(matB);
      if (op === 'detA') return { scalar: matrixOps.det(A) };
      if (op === 'traceA') return { scalar: matrixOps.trace(A) };
      if (op === 'rankA') return { scalar: matrixOps.rank(A) };
      if (op === 'eigenA') {
        if (size !== 2) throw new Error('اختر الحجم 2×2 لحساب القيم الذاتية');
        const [e1, e2] = matrixOps.eigen2x2(A);
        return { text: `λ₁ = ${complexOps.format(e1)}   ,   λ₂ = ${complexOps.format(e2)}` };
      }
      if (op === 'rrefA') return { matrix: matrixOps.rref(A) };
      if (op === 'scalarA') return { matrix: matrixOps.scalarMul(A, Number(scalarK) || 0) };
      if (op === 'powA') return { matrix: matrixOps.power(A, Math.round(Number(powerN) || 2)) };
      if (op === 'add') return { matrix: matrixOps.add(A, B) };
      if (op === 'sub') return { matrix: matrixOps.sub(A, B) };
      if (op === 'mul') return { matrix: matrixOps.mul(A, B) };
      if (op === 'transA') return { matrix: matrixOps.transpose(A) };
      return { matrix: matrixOps.inverse(A) };
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'خطأ في المصفوفة' };
    }
  }, [matA, matB, size, op, scalarK, powerN]);

  const updateCell = (which: 'A' | 'B', r: number, c: number, raw: string) => {
    const val = Number(raw);
    const setter = which === 'A' ? setMatA : setMatB;
    setter((prev) =>
      prev.map((row, ri) =>
        ri === r ? row.map((cell, ci) => (ci === c ? (Number.isFinite(val) ? val : 0) : cell)) : row
      )
    );
  };

  const fillIdentity = (which: 'A' | 'B') => {
    const setter = which === 'A' ? setMatA : setMatB;
    setter((prev) => prev.map((row, ri) => row.map((_, ci) => (ri === ci ? 1 : 0))));
  };

  const fillZero = (which: 'A' | 'B') => {
    const setter = which === 'A' ? setMatA : setMatB;
    setter((prev) => prev.map((row) => row.map(() => 0)));
  };

  const showB = op === 'add' || op === 'sub' || op === 'mul';

  return (
    <div className="space-y-3" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="flex flex-wrap items-center gap-1.5">
        {([2, 3, 4] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSize(s)}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
              size === s ? 'bg-sky-600 text-white' : 'bg-slate-200 dark:bg-zinc-800'
            }`}
          >
            {s}×{s}
          </button>
        ))}
        <div className="flex flex-wrap gap-1">
          {[
            { id: 'detA', label: 'det(A)' },
            { id: 'invA', label: 'A⁻¹' },
            { id: 'transA', label: 'Aᵀ' },
            { id: 'traceA', label: 'tr(A)' },
            { id: 'rrefA', label: 'RREF' },
            { id: 'rankA', label: 'rank' },
            { id: 'eigenA', label: 'λ (2×2)' },
            { id: 'scalarA', label: 'k·A' },
            { id: 'powA', label: 'Aⁿ' },
            { id: 'add', label: 'A+B' },
            { id: 'sub', label: 'A−B' },
            { id: 'mul', label: 'A×B' },
          ].map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => setOp(o.id as typeof op)}
              className={`px-2 py-1 rounded-lg text-[11px] font-mono-tabular cursor-pointer ${
                op === o.id ? 'bg-amber-500 text-black font-bold' : 'bg-slate-100 dark:bg-zinc-800'
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {(op === 'scalarA' || op === 'powA') && (
        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500">{op === 'scalarA' ? 'k =' : 'n ='}</span>
          <input
            dir="ltr"
            type="number"
            value={op === 'scalarA' ? scalarK : powerN}
            onChange={(e) => (op === 'scalarA' ? setScalarK(e.target.value) : setPowerN(e.target.value))}
            className="w-24 px-2 py-1 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono-tabular"
          />
        </div>
      )}

      <div className={`grid gap-3 ${showB ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`} dir="ltr">
        {(['A', ...(showB ? ['B'] : [])] as Array<'A' | 'B'>).map((which) => {
          const data = which === 'A' ? matA : matB;
          return (
            <div key={which} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-500">Matrix {which}</span>
                <div className="flex items-center gap-2 text-[10px]">
                  <button type="button" onClick={() => fillIdentity(which)} className="text-sky-600 hover:underline cursor-pointer">I</button>
                  <button type="button" onClick={() => fillZero(which)} className="text-slate-500 hover:underline cursor-pointer">0</button>
                </div>
              </div>
              <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}>
                {Array.from({ length: size }, (_, r) =>
                  Array.from({ length: size }, (_, c) => (
                    <input
                      key={`${r}-${c}`}
                      type="number"
                      step="any"
                      value={data[r][c]}
                      onChange={(e) => updateCell(which, r, c, e.target.value)}
                      className="w-full px-1.5 py-1.5 text-center rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono-tabular text-xs sm:text-sm"
                    />
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 p-3" dir="ltr">
        {'error' in output && output.error ? (
          <div className="text-xs text-rose-500 text-right" dir="rtl">{output.error}</div>
        ) : 'text' in output && output.text ? (
          <div className="text-sm font-mono-tabular font-bold text-center text-sky-700 dark:text-sky-300">{output.text}</div>
        ) : 'scalar' in output && output.scalar !== undefined ? (
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500">Result</span>
            <button
              type="button"
              onClick={() => onInsert(formatCalculatorNumber(output.scalar))}
              className="text-lg font-bold font-mono-tabular text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
            >
              {formatCalculatorNumber(output.scalar)}
            </button>
          </div>
        ) : 'matrix' in output && output.matrix ? (
          <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}>
            {output.matrix.flatMap((row, r) =>
              row.map((val, c) => (
                <div
                  key={`${r}-${c}`}
                  className="py-1.5 px-1.5 text-center rounded-lg bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 font-mono-tabular text-xs sm:text-sm font-semibold"
                >
                  {formatCalculatorNumber(val)}
                </div>
              ))
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
};

// ── VECTOR PANEL ─────────────────────────────────────────────────────────

export const VectorPanel: React.FC<InsertProps & { angleUnit: AngleUnit }> = ({ isAr, angleUnit, onInsert }) => {
  const [a, setA] = useState<Vec3>([3, 4, 0]);
  const [b, setB] = useState<Vec3>([1, 2, 2]);

  const stats = useMemo(() => {
    const dot = vectorOps.dot(a, b);
    const cross = vectorOps.cross(a, b);
    const magA = vectorOps.mag(a);
    const magB = vectorOps.mag(b);
    let ang = '—';
    let unitA: Vec3 | null = null;
    let projAB: Vec3 | null = null;
    try {
      ang = `${formatCalculatorNumber(vectorOps.angle(a, b, angleUnit))} ${angleUnit}`;
    } catch {
      ang = '—';
    }
    try {
      unitA = vectorOps.normalize(a);
    } catch {
      unitA = null;
    }
    try {
      projAB = vectorOps.project(a, b);
    } catch {
      projAB = null;
    }
    return { add: vectorOps.add(a, b), sub: vectorOps.sub(a, b), dot, cross, magA, magB, ang, unitA, projAB };
  }, [a, b, angleUnit]);

  const fmtVec = (v: Vec3) => `(${v.map((n) => formatCalculatorNumber(n)).join(', ')})`;

  return (
    <div className="space-y-3" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" dir="ltr">
        {[
          { label: 'Vector A', vec: a, set: setA },
          { label: 'Vector B', vec: b, set: setB },
        ].map((item) => (
          <div key={item.label} className="space-y-1">
            <div className="text-xs font-bold text-slate-500">{item.label} (x, y, z)</div>
            <div className="grid grid-cols-3 gap-1.5">
              {([0, 1, 2] as const).map((i) => (
                <input
                  key={i}
                  type="number"
                  step="any"
                  value={item.vec[i]}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    const next = [...item.vec] as Vec3;
                    next[i] = Number.isFinite(n) ? n : 0;
                    item.set(next);
                  }}
                  className="px-2 py-1.5 text-center rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono-tabular text-sm"
                />
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs font-mono-tabular" dir="ltr">
        {[
          { k: 'A · B', v: formatCalculatorNumber(stats.dot), ins: formatCalculatorNumber(stats.dot) },
          { k: '|A|', v: formatCalculatorNumber(stats.magA), ins: formatCalculatorNumber(stats.magA) },
          { k: '|B|', v: formatCalculatorNumber(stats.magB), ins: formatCalculatorNumber(stats.magB) },
          { k: '∠(A, B)', v: stats.ang },
          { k: 'A + B', v: fmtVec(stats.add) },
          { k: 'A − B', v: fmtVec(stats.sub) },
          { k: 'A × B', v: fmtVec(stats.cross) },
          { k: 'Â (unit A)', v: stats.unitA ? fmtVec(stats.unitA.map((x) => Number(x.toFixed(3))) as Vec3) : '—' },
          { k: 'proj_B(A)', v: stats.projAB ? fmtVec(stats.projAB.map((x) => Number(x.toFixed(3))) as Vec3) : '—' },
        ].map((row) => (
          <div key={row.k} className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
            <span className="text-slate-500">{row.k}</span>
            {row.ins ? (
              <button type="button" onClick={() => onInsert(row.ins!)} className="font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer">
                {row.v}
              </button>
            ) : (
              <span className="font-bold truncate">{row.v}</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

// ── STATISTICS & REGRESSION PANEL ────────────────────────────────────────

export const StatPanel: React.FC<InsertProps> = ({ isAr, onInsert }) => {
  const [mode, setMode] = useState<'1var' | '2var'>('1var');
  const [raw, setRaw] = useState('12, 15, 18, 22, 22, 25, 30, 34');
  const [rawX, setRawX] = useState('1, 2, 3, 4, 5, 6');
  const [rawY, setRawY] = useState('2.1, 3.9, 6.2, 8.0, 9.8, 12.1');
  const [predictX, setPredictX] = useState('10');

  const nums = useMemo(
    () =>
      raw
        .split(/[\s,;،]+/)
        .map((s) => Number(s))
        .filter((n) => Number.isFinite(n)),
    [raw]
  );

  const summary = useMemo(() => computeStats(nums), [nums]);
  const bins = useMemo(() => histogramBins(nums, 6), [nums]);
  const maxBin = Math.max(1, ...bins.map((b) => b.count));

  const regPoints = useMemo(() => {
    const xs = rawX.split(/[\s,;،]+/).map(Number).filter(Number.isFinite);
    const ys = rawY.split(/[\s,;،]+/).map(Number).filter(Number.isFinite);
    const len = Math.min(xs.length, ys.length);
    return Array.from({ length: len }, (_, i) => ({ x: xs[i], y: ys[i] }));
  }, [rawX, rawY]);

  const reg = useMemo(() => linearRegression(regPoints), [regPoints]);

  return (
    <div className="space-y-3" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="flex gap-1.5">
        <button
          type="button"
          onClick={() => setMode('1var')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
            mode === '1var' ? 'bg-sky-600 text-white' : 'bg-slate-200 dark:bg-zinc-800'
          }`}
        >
          {isAr ? 'إحصاء متغير واحد (1-VAR)' : '1-Var Stats'}
        </button>
        <button
          type="button"
          onClick={() => setMode('2var')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
            mode === '2var' ? 'bg-sky-600 text-white' : 'bg-slate-200 dark:bg-zinc-800'
          }`}
        >
          {isAr ? 'الانحدار الخطي (2-VAR)' : 'Linear Regression'}
        </button>
      </div>

      {mode === '1var' ? (
        <>
          <label className="block space-y-1 text-xs">
            <span className="text-slate-500">
              {isAr ? 'أدخل القيم مفصولة بفاصلة أو مسافة:' : 'Enter values separated by comma or space:'}
            </span>
            <textarea
              dir="ltr"
              rows={2}
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono-tabular text-sm"
            />
          </label>

          {!summary ? (
            <div className="text-xs text-slate-500">{isAr ? 'أدخل رقمًا واحدًا على الأقل.' : 'Enter at least one number.'}</div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono-tabular">
                {[
                  { l: isAr ? 'العدد (n)' : 'Count', v: String(summary.n) },
                  { l: isAr ? 'المجموع (Σx)' : 'Sum', v: formatCalculatorNumber(summary.sum) },
                  { l: isAr ? 'المتوسط (x̄)' : 'Mean', v: formatCalculatorNumber(summary.mean) },
                  { l: isAr ? 'الوسيط' : 'Median', v: formatCalculatorNumber(summary.median) },
                  { l: isAr ? 'الربيع الأول (Q1)' : 'Q1', v: formatCalculatorNumber(summary.q1) },
                  { l: isAr ? 'الربيع الثالث (Q3)' : 'Q3', v: formatCalculatorNumber(summary.q3) },
                  { l: isAr ? 'المدى الربيعي (IQR)' : 'IQR', v: formatCalculatorNumber(summary.iqr) },
                  { l: isAr ? 'المنوال' : 'Mode', v: summary.mode.length ? summary.mode.join(', ') : '—' },
                  { l: isAr ? 'أقل قيمة' : 'Min', v: formatCalculatorNumber(summary.min) },
                  { l: isAr ? 'أعلى قيمة' : 'Max', v: formatCalculatorNumber(summary.max) },
                  { l: isAr ? 'الانحراف (σ)' : 'StdDev σ', v: formatCalculatorNumber(summary.stdDevPop) },
                  { l: isAr ? 'الانحراف (s)' : 'StdDev s', v: formatCalculatorNumber(summary.stdDevSample) },
                  { l: isAr ? 'التباين (s²)' : 'Var s²', v: formatCalculatorNumber(summary.varianceSample) },
                  { l: isAr ? 'الوسط الهندسي' : 'Geo Mean', v: summary.geometricMean !== null ? formatCalculatorNumber(summary.geometricMean) : '—' },
                  { l: isAr ? 'الوسط التوافقي' : 'Harm Mean', v: summary.harmonicMean !== null ? formatCalculatorNumber(summary.harmonicMean) : '—' },
                  { l: isAr ? 'الالتواء' : 'Skewness', v: summary.skewness !== null ? formatCalculatorNumber(summary.skewness) : '—' },
                ].map((item) => (
                  <button
                    key={item.l}
                    type="button"
                    onClick={() => {
                      if (item.v !== '—' && !item.v.includes(',')) onInsert(item.v);
                    }}
                    className="text-start p-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 hover:border-sky-500/60 cursor-pointer"
                  >
                    <div className="text-[10px] text-slate-500">{item.l}</div>
                    <div dir="ltr" className="font-bold text-sm truncate">{item.v}</div>
                  </button>
                ))}
              </div>

              {/* Clean inline SVG Histogram */}
              {bins.length > 1 && (
                <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-2.5" dir="ltr">
                  <div className="text-[10px] font-bold text-slate-500 mb-1">Histogram</div>
                  <svg viewBox="0 0 360 95" className="w-full h-24">
                    {bins.map((bin, i) => {
                      const bw = 340 / bins.length;
                      const bh = (bin.count / maxBin) * 64;
                      return (
                        <g key={i}>
                          <rect
                            x={10 + i * bw + 2}
                            y={74 - bh}
                            width={bw - 4}
                            height={Math.max(2, bh)}
                            rx="3"
                            fill="#0284c7"
                            fillOpacity="0.82"
                          />
                          <text x={10 + i * bw + bw / 2} y={70 - bh} textAnchor="middle" fontSize="9" fill="currentColor" className="text-slate-600 dark:text-slate-300">
                            {bin.count}
                          </text>
                          <text x={10 + i * bw + bw / 2} y={88} textAnchor="middle" fontSize="8" fill="#64748b">
                            {bin.from.toFixed(0)}–{bin.to.toFixed(0)}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              )}
            </>
          )}
        </>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <label className="space-y-1">
              <span className="text-slate-500">X values</span>
              <input dir="ltr" type="text" value={rawX} onChange={(e) => setRawX(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono-tabular" />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Y values</span>
              <input dir="ltr" type="text" value={rawY} onChange={(e) => setRawY(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono-tabular" />
            </label>
          </div>
          {reg ? (
            <>
              <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 p-3 space-y-2 text-xs font-mono-tabular" dir="ltr">
                <div className="text-sm font-bold text-sky-700 dark:text-sky-300">
                  ŷ = {formatCalculatorNumber(reg.slope)}x {reg.intercept >= 0 ? '+' : '−'} {formatCalculatorNumber(Math.abs(reg.intercept))}
                </div>
                <div className="flex flex-wrap gap-4 text-slate-600 dark:text-slate-300">
                  <span>r = <strong>{reg.r.toFixed(5)}</strong></span>
                  <span>R² = <strong>{reg.r2.toFixed(5)}</strong></span>
                  <span>n = <strong>{reg.n}</strong></span>
                </div>
                <div className="pt-2 border-t border-slate-200 dark:border-zinc-800 flex items-center gap-2">
                  <span>Predict at x =</span>
                  <input type="number" value={predictX} onChange={(e) => setPredictX(e.target.value)} className="w-20 px-2 py-0.5 rounded border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950" />
                  <button
                    type="button"
                    onClick={() => onInsert(formatCalculatorNumber(reg.predict(Number(predictX) || 0)))}
                    className="font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    ŷ = {formatCalculatorNumber(reg.predict(Number(predictX) || 0))}
                  </button>
                </div>
              </div>

              {/* Scatter SVG plot with fit line */}
              {(() => {
                const xs = regPoints.map((p) => p.x);
                const ys = regPoints.map((p) => p.y);
                const minX = Math.min(...xs);
                const maxX = Math.max(...xs);
                const minY = Math.min(...ys, reg.predict(minX), reg.predict(maxX));
                const maxY = Math.max(...ys, reg.predict(minX), reg.predict(maxX));
                const sx = (x: number) => 24 + ((x - minX) / (maxX - minX || 1)) * 312;
                const sy = (y: number) => 118 - ((y - minY) / (maxY - minY || 1)) * 96;
                return (
                  <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-2" dir="ltr">
                    <svg viewBox="0 0 360 132" className="w-full h-32">
                      <line x1={sx(minX)} y1={sy(reg.predict(minX))} x2={sx(maxX)} y2={sy(reg.predict(maxX))} stroke="#e11d48" strokeWidth="2" strokeDasharray="4 3" />
                      {regPoints.map((p, i) => (
                        <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r="4" fill="#0284c7" />
                      ))}
                    </svg>
                  </div>
                );
              })()}
            </>
          ) : (
            <div className="text-xs text-slate-500">{isAr ? 'أدخل نقطتين على الأقل.' : 'Enter at least 2 points.'}</div>
          )}
        </div>
      )}
    </div>
  );
};

// ── COMPLEX PANEL WITH ARGAND PLANE ──────────────────────────────────────

export const ComplexPanel: React.FC<{ isAr: boolean; angleUnit: AngleUnit }> = ({ isAr, angleUnit }) => {
  const [aRe, setARe] = useState('3');
  const [aIm, setAIm] = useState('4');
  const [bRe, setBRe] = useState('1');
  const [bIm, setBIm] = useState('-2');
  const [powN, setPowN] = useState('2');

  const a = { re: Number(aRe) || 0, im: Number(aIm) || 0 };
  const b = { re: Number(bRe) || 0, im: Number(bIm) || 0 };
  const polarA = complexOps.toPolar(a, angleUnit);

  let divText = '—';
  try {
    divText = complexOps.format(complexOps.div(a, b));
  } catch (e) {
    divText = e instanceof Error ? e.message : 'Error';
  }

  const maxCoord = Math.max(5, Math.abs(a.re), Math.abs(a.im), Math.abs(b.re), Math.abs(b.im)) * 1.2;
  const cx = 110;
  const cy = 90;
  const scale = 72 / maxCoord;

  return (
    <div className="space-y-3" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" dir="ltr">
        <div className="space-y-1">
          <div className="text-xs font-bold text-sky-600">z₁ = a + bi</div>
          <div className="flex gap-1.5">
            <input type="number" step="any" value={aRe} onChange={(e) => setARe(e.target.value)} className="w-1/2 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono-tabular text-sm" />
            <input type="number" step="any" value={aIm} onChange={(e) => setAIm(e.target.value)} className="w-1/2 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono-tabular text-sm" />
          </div>
        </div>
        <div className="space-y-1">
          <div className="text-xs font-bold text-rose-600">z₂ = c + di</div>
          <div className="flex gap-1.5">
            <input type="number" step="any" value={bRe} onChange={(e) => setBRe(e.target.value)} className="w-1/2 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono-tabular text-sm" />
            <input type="number" step="any" value={bIm} onChange={(e) => setBIm(e.target.value)} className="w-1/2 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono-tabular text-sm" />
          </div>
        </div>
        <label className="space-y-1 text-xs">
          <span className="text-slate-500 font-bold">Power n (z₁ⁿ)</span>
          <input type="number" step="1" value={powN} onChange={(e) => setPowN(e.target.value)} className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono-tabular text-sm" />
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[1fr_220px] gap-3 items-center" dir="ltr">
        <div className="grid grid-cols-2 gap-1.5 text-xs font-mono-tabular">
          {[
            ['z₁ + z₂', complexOps.format(complexOps.add(a, b))],
            ['z₁ − z₂', complexOps.format(complexOps.sub(a, b))],
            ['z₁ × z₂', complexOps.format(complexOps.mul(a, b))],
            ['z₁ ÷ z₂', divText],
            ['Polar z₁', `${formatCalculatorNumber(polarA.r)} ∠ ${formatCalculatorNumber(polarA.theta)}°`],
            ['conj(z₁)', complexOps.format(complexOps.conj(a))],
            [`z₁^${powN}`, complexOps.format(complexOps.pow(a, Number(powN) || 0))],
            ['√z₁', complexOps.format(complexOps.sqrt(a))],
            ['exp(z₁)', complexOps.format(complexOps.exp(a))],
            ['|z₂|', formatCalculatorNumber(complexOps.abs(b))],
          ].map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
              <span className="text-slate-500">{k}</span>
              <span className="font-bold truncate">{v}</span>
            </div>
          ))}
        </div>

        {/* Argand Plane SVG */}
        <svg viewBox="0 0 220 180" className="w-full h-44 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
          <line x1={12} y1={cy} x2={208} y2={cy} stroke="#94a3b8" strokeWidth="1" />
          <line x1={cx} y1={12} x2={cx} y2={168} stroke="#94a3b8" strokeWidth="1" />
          <text x={200} y={cy - 5} fontSize="9" fill="#64748b">Re</text>
          <text x={cx + 5} y={20} fontSize="9" fill="#64748b">Im</text>
          <line x1={cx} y1={cy} x2={cx + a.re * scale} y2={cy - a.im * scale} stroke="#0284c7" strokeWidth="2.2" />
          <circle cx={cx + a.re * scale} cy={cy - a.im * scale} r="4" fill="#0284c7" />
          <line x1={cx} y1={cy} x2={cx + b.re * scale} y2={cy - b.im * scale} stroke="#e11d48" strokeWidth="2" />
          <circle cx={cx + b.re * scale} cy={cy - b.im * scale} r="3.5" fill="#e11d48" />
        </svg>
      </div>
    </div>
  );
};

// ── DISTRIBUTIONS PANEL ──────────────────────────────────────────────────

export const DistrPanel: React.FC<InsertProps> = ({ isAr, onInsert }) => {
  const [kind, setKind] = useState<'normal' | 'binomial' | 'poisson' | 'exp' | 'geom' | 't'>('normal');
  const [x, setX] = useState('1.96');
  const [mu, setMu] = useState('0');
  const [sigma, setSigma] = useState('1');
  const [prob, setProb] = useState('0.975');
  const [n, setN] = useState('10');
  const [k, setK] = useState('3');
  const [p, setP] = useState('0.5');
  const [lam, setLam] = useState('4');
  const [df, setDf] = useState('10');

  const out = useMemo(() => {
    try {
      if (kind === 'normal') {
        const xv = Number(x);
        const mv = Number(mu);
        const sv = Number(sigma);
        const cdf = distributions.normalCdf(xv, mv, sv);
        return [
          { l: 'PDF f(x)', v: formatCalculatorNumber(distributions.normalPdf(xv, mv, sv)) },
          { l: 'CDF P(X ≤ x)', v: formatCalculatorNumber(cdf) },
          { l: 'P(X > x)', v: formatCalculatorNumber(1 - cdf) },
          { l: 'InvNormal Φ⁻¹(p)', v: formatCalculatorNumber(distributions.normalInv(Number(prob), mv, sv)) },
        ];
      }
      if (kind === 'binomial') {
        const val = distributions.binomialPmf(Number(k), Number(n), Number(p));
        return [{ l: 'P(X = k)', v: formatCalculatorNumber(val) }];
      }
      if (kind === 'poisson') {
        const val = distributions.poissonPmf(Number(k), Number(lam));
        return [{ l: 'P(X = k)', v: formatCalculatorNumber(val) }];
      }
      if (kind === 'exp') {
        return [
          { l: 'PDF f(x)', v: formatCalculatorNumber(distributions.exponentialPdf(Number(x), Number(lam))) },
          { l: 'CDF P(X ≤ x)', v: formatCalculatorNumber(distributions.exponentialCdf(Number(x), Number(lam))) },
        ];
      }
      if (kind === 'geom') {
        return [
          { l: 'PMF P(X = k)', v: formatCalculatorNumber(distributions.geometricPmf(Number(k), Number(p))) },
          { l: 'CDF P(X ≤ k)', v: formatCalculatorNumber(distributions.geometricCdf(Number(k), Number(p))) },
        ];
      }
      return [
        { l: 'Student-t PDF', v: formatCalculatorNumber(distributions.studentTPdf(Number(x), Number(df))) },
        { l: 'Chi-Square PDF (x>0)', v: formatCalculatorNumber(distributions.chiSquarePdf(Math.max(0.01, Number(x)), Number(df))) },
      ];
    } catch (e) {
      return [{ l: isAr ? 'خطأ' : 'Error', v: e instanceof Error ? e.message : 'Invalid' }];
    }
  }, [kind, x, mu, sigma, prob, n, k, p, lam, df, isAr]);

  const inputCls =
    'w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono-tabular';

  // Inline normal bell preview
  const bellPath = useMemo(() => {
    if (kind !== 'normal') return '';
    const mv = Number(mu) || 0;
    const sv = Math.max(0.01, Number(sigma) || 1);
    const pts: string[] = [];
    for (let i = 0; i <= 60; i++) {
      const z = -3.5 + (i / 60) * 7;
      const xv = mv + z * sv;
      const y = distributions.normalPdf(xv, mv, sv) * sv;
      pts.push(`${i === 0 ? 'M' : 'L'}${(10 + (i / 60) * 340).toFixed(1)},${(74 - y * 155).toFixed(1)}`);
    }
    return pts.join(' ');
  }, [kind, mu, sigma]);

  return (
    <div className="space-y-3" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'normal', l: isAr ? 'طبيعي' : 'Normal' },
          { id: 'binomial', l: isAr ? 'ذو الحدين' : 'Binomial' },
          { id: 'poisson', l: isAr ? 'بواسون' : 'Poisson' },
          { id: 'exp', l: isAr ? 'أسي' : 'Exponential' },
          { id: 'geom', l: isAr ? 'هندسي' : 'Geometric' },
          { id: 't', l: 't / χ²' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setKind(t.id as typeof kind)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
              kind === t.id ? 'bg-sky-600 text-white' : 'bg-slate-200 dark:bg-zinc-800'
            }`}
          >
            {t.l}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs" dir="ltr">
        {kind === 'normal' && (
          <>
            <label className="space-y-1"><span>x</span><input type="number" step="any" value={x} onChange={(e) => setX(e.target.value)} className={inputCls} /></label>
            <label className="space-y-1"><span>μ</span><input type="number" step="any" value={mu} onChange={(e) => setMu(e.target.value)} className={inputCls} /></label>
            <label className="space-y-1"><span>σ</span><input type="number" step="any" value={sigma} onChange={(e) => setSigma(e.target.value)} className={inputCls} /></label>
            <label className="space-y-1"><span>p (inv)</span><input type="number" step="0.005" value={prob} onChange={(e) => setProb(e.target.value)} className={inputCls} /></label>
          </>
        )}
        {kind === 'binomial' && (
          <>
            <label className="space-y-1"><span>n</span><input type="number" value={n} onChange={(e) => setN(e.target.value)} className={inputCls} /></label>
            <label className="space-y-1"><span>k</span><input type="number" value={k} onChange={(e) => setK(e.target.value)} className={inputCls} /></label>
            <label className="space-y-1"><span>p</span><input type="number" step="0.01" value={p} onChange={(e) => setP(e.target.value)} className={inputCls} /></label>
          </>
        )}
        {kind === 'poisson' && (
          <>
            <label className="space-y-1"><span>k</span><input type="number" value={k} onChange={(e) => setK(e.target.value)} className={inputCls} /></label>
            <label className="space-y-1"><span>λ</span><input type="number" step="any" value={lam} onChange={(e) => setLam(e.target.value)} className={inputCls} /></label>
          </>
        )}
        {kind === 'exp' && (
          <>
            <label className="space-y-1"><span>x</span><input type="number" step="any" value={x} onChange={(e) => setX(e.target.value)} className={inputCls} /></label>
            <label className="space-y-1"><span>λ</span><input type="number" step="any" value={lam} onChange={(e) => setLam(e.target.value)} className={inputCls} /></label>
          </>
        )}
        {kind === 'geom' && (
          <>
            <label className="space-y-1"><span>k (≥1)</span><input type="number" value={k} onChange={(e) => setK(e.target.value)} className={inputCls} /></label>
            <label className="space-y-1"><span>p</span><input type="number" step="0.01" value={p} onChange={(e) => setP(e.target.value)} className={inputCls} /></label>
          </>
        )}
        {kind === 't' && (
          <>
            <label className="space-y-1"><span>x / t</span><input type="number" step="any" value={x} onChange={(e) => setX(e.target.value)} className={inputCls} /></label>
            <label className="space-y-1"><span>df / k</span><input type="number" step="1" value={df} onChange={(e) => setDf(e.target.value)} className={inputCls} /></label>
          </>
        )}
      </div>

      {kind === 'normal' && bellPath && (
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-2" dir="ltr">
          <svg viewBox="0 0 360 86" className="w-full h-20">
            <line x1={10} y1={74} x2={350} y2={74} stroke="#94a3b8" strokeWidth="1" />
            <path d={bellPath} fill="none" stroke="#0284c7" strokeWidth="2.2" />
          </svg>
        </div>
      )}

      <div className="space-y-1.5">
        {out.map((item) => (
          <div key={item.l} className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs">
            <span>{item.l}</span>
            <button
              type="button"
              dir="ltr"
              onClick={() => { if (!Number.isNaN(Number(item.v))) onInsert(item.v); }}
              className="font-mono-tabular font-bold text-sm text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
            >
              {item.v}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

// ── CONSTANTS & SI PREFIXES ──────────────────────────────────────────────

export const ConstantsPanel: React.FC<InsertProps> = ({ isAr, onInsert }) => {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('الكل');
  const categories = useMemo(() => ['الكل', ...Array.from(new Set(PHYSICAL_CONSTANTS.map((c) => c.category)))], []);

  const items = PHYSICAL_CONSTANTS.filter((c) => {
    if (cat !== 'الكل' && c.category !== cat) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      c.nameAr.includes(query) ||
      c.nameEn.toLowerCase().includes(q) ||
      c.symbol.toLowerCase().includes(q) ||
      c.category.includes(query)
    );
  });

  return (
    <div className="space-y-2.5" dir={isAr ? 'rtl' : 'ltr'}>
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={isAr ? 'ابحث في 36 ثابتًا فيزيائيًا وكونيًا...' : 'Search 36 constants...'}
        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs sm:text-sm"
      />
      <div className="flex flex-wrap gap-1.5">
        {categories.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCat(c)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
              cat === c ? 'bg-sky-600 text-white' : 'bg-slate-100 dark:bg-zinc-800'
            }`}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="space-y-1.5 max-h-80 overflow-y-auto">
        {items.map((c) => (
          <button
            key={c.symbol}
            type="button"
            onClick={() => onInsert(c.value)}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 hover:border-sky-500/60 bg-slate-50 dark:bg-zinc-900 text-start cursor-pointer"
          >
            <div className="min-w-0">
              <div className="text-xs font-bold flex items-center gap-2">
                <span className="font-mono-tabular text-amber-700 dark:text-amber-300">{c.symbol}</span>
                <span className="truncate">{isAr ? c.nameAr : c.nameEn}</span>
              </div>
              <div className="text-[11px] text-slate-500">{c.category} · {c.unit}</div>
            </div>
            <span dir="ltr" className="font-mono-tabular text-xs font-semibold shrink-0">{c.value}</span>
          </button>
        ))}
      </div>
    </div>
  );
};

export const SiPrefixesPanel: React.FC<InsertProps> = ({ isAr, onInsert }) => {
  const [query, setQuery] = useState('');
  const filtered = SI_PREFIXES.filter(
    (p) => !query.trim() || `${p.symbol} ${p.nameAr} ${p.factor}`.toLowerCase().includes(query.toLowerCase())
  );
  return (
    <div className="space-y-2.5" dir={isAr ? 'rtl' : 'ltr'}>
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={isAr ? 'ابحث في 24 بادئة دولية (كويتا إلى كويكتو)...' : 'Search 24 SI prefixes...'}
        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs sm:text-sm"
      />
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-80 overflow-y-auto">
        {filtered.map((p) => (
          <button
            key={p.symbol}
            type="button"
            onClick={() => onInsert(p.insert)}
            className="flex items-center justify-between px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 hover:border-sky-500/60 cursor-pointer"
          >
            <div className="text-start">
              <div className="text-sm font-bold font-mono-tabular">{p.symbol}</div>
              <div className="text-[10px] text-slate-500">{p.nameAr}</div>
            </div>
            <span dir="ltr" className="font-mono-tabular text-xs text-sky-600 dark:text-sky-400 font-semibold">{p.factor}</span>
          </button>
        ))}
      </div>
    </div>
  );
};

// ── EQUATION SOLVER PANEL ────────────────────────────────────────────────

export const SolverPanel: React.FC<InsertProps & { angleUnit: AngleUnit; initialExpr?: string }> = ({
  isAr,
  angleUnit,
  initialExpr,
  onInsert,
}) => {
  const [eq, setEq] = useState(initialExpr && /[xX]/.test(initialExpr) ? initialExpr : 'x^2 - 5*x + 6 = 0');
  const [guess, setGuess] = useState('1');
  const [result, setResult] = useState<{ ok: true; root: number; residual: number; iterations: number } | { ok: false; error: string } | null>(null);

  const runSolve = () => {
    const res = solveEquation(eq, Number(guess) || 0, 'x', { angleUnit });
    setResult(res);
  };

  return (
    <div className="space-y-3" dir={isAr ? 'rtl' : 'ltr'}>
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
          onClick={runSolve}
          className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-black font-bold text-sm cursor-pointer"
        >
          SOLVE
        </button>
      </div>
      {result && (
        <div className={`p-3 rounded-xl border text-xs ${result.ok ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-rose-500/40 bg-rose-500/10'}`}>
          {result.ok ? (
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-slate-500">{isAr ? `تم الحل خلال ${result.iterations} خطوة` : `Solved in ${result.iterations} iterations`}</div>
                <div dir="ltr" className="text-xl font-bold font-mono-tabular">x = {formatCalculatorNumber(result.root)}</div>
              </div>
              <button
                type="button"
                onClick={() => onInsert(formatCalculatorNumber(result.root))}
                className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-medium cursor-pointer"
              >
                {isAr ? 'إدراج' : 'Insert'}
              </button>
            </div>
          ) : (
            <span className="text-rose-600 dark:text-rose-300 font-medium">{result.error}</span>
          )}
        </div>
      )}
    </div>
  );
};
