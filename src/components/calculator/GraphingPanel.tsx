import React, { useMemo, useState } from 'react';
import {
  Download,
  Plus,
  RotateCcw,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { type AngleUnit, evaluateExpression, formatCalculatorNumber } from '../../contract/calculator.ts';

interface GraphingPanelProps {
  isAr: boolean;
  angleUnit: AngleUnit;
  initialExpr?: string;
}

const CURVE_COLORS = ['#0284c7', '#e11d48', '#059669', '#d97706', '#7c3aed'];

const PRESETS: Array<{ labelAr: string; labelEn: string; exprs: string[] }> = [
  { labelAr: 'مثلثية', labelEn: 'Trig', exprs: ['sin(x)', 'cos(x)'] },
  { labelAr: 'تربيعية وخطية', labelEn: 'Quadratic', exprs: ['0.25*x^2 - 2', 'x'] },
  { labelAr: 'تكعيبية', labelEn: 'Cubic', exprs: ['0.1*x^3 - x'] },
  { labelAr: 'أسية ولوغاريتم', labelEn: 'Exp / Ln', exprs: ['exp(x/3)', 'ln(x)'] },
  { labelAr: 'تخميد موجي', labelEn: 'Damped', exprs: ['4*exp(-0.2*abs(x))*cos(2*x)'] },
];

export const GraphingPanel: React.FC<GraphingPanelProps> = ({ isAr, angleUnit, initialExpr }) => {
  const [curves, setCurves] = useState<Array<{ id: number; expr: string; color: string }>>([
    { id: 1, expr: initialExpr && /[xX]/.test(initialExpr) ? initialExpr : 'sin(x)', color: CURVE_COLORS[0] },
    { id: 2, expr: '0.2*x^2 - 1', color: CURVE_COLORS[1] },
  ]);
  const [xMin, setXMin] = useState(-10);
  const [xMax, setXMax] = useState(10);
  const [yMin, setYMin] = useState(-6);
  const [yMax, setYMax] = useState(6);
  const [traceX, setTraceX] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const [showDeriv, setShowDeriv] = useState(false);
  const [showIntegral, setShowIntegral] = useState(false);
  const [intA, setIntA] = useState(0);
  const [intB, setIntB] = useState(3);

  const W = 560;
  const H = 310;

  const toSvgX = (x: number) => ((x - xMin) / (xMax - xMin)) * W;
  const toSvgY = (y: number) => H - ((y - yMin) / (yMax - yMin)) * H;

  const evalAt = (expr: string, x: number): number | null => {
    if (!expr.trim()) return null;
    const r = evaluateExpression(expr, { angleUnit, vars: { x } });
    return r.ok && Number.isFinite(r.value) ? r.value : null;
  };

  const derivAt = (expr: string, x: number): number | null => {
    const h = 1e-4;
    const p = evalAt(expr, x + h);
    const m = evalAt(expr, x - h);
    if (p === null || m === null) return null;
    return (p - m) / (2 * h);
  };

  const plotted = useMemo(() => {
    const samples = 280;
    const dx = (xMax - xMin) / samples;
    return curves.map((curve) => {
      if (!curve.expr.trim()) return { ...curve, paths: [] as string[], roots: [] as number[], error: null as string | null };
      const paths: string[] = [];
      const roots: number[] = [];
      let current: string[] = [];
      let prevY: number | null = null;
      let prevX: number | null = null;
      let err: string | null = null;
      for (let i = 0; i <= samples; i++) {
        const x = xMin + i * dx;
        const res = evaluateExpression(curve.expr, { angleUnit, vars: { x } });
        if (!res.ok || !Number.isFinite(res.value)) {
          if (i === 0 && !res.ok) err = res.error;
          if (current.length > 1) paths.push(current.join(' '));
          current = [];
          prevY = null;
          prevX = null;
          continue;
        }
        const y = res.value;
        if (prevY !== null && Math.abs(y - prevY) > (yMax - yMin) * 2.5) {
          if (current.length > 1) paths.push(current.join(' '));
          current = [];
        } else if (prevY !== null && prevX !== null && prevY * y <= 0 && Math.abs(prevY - y) < (yMax - yMin)) {
          // Linear root interpolation
          const root = prevX - (prevY * (x - prevX)) / (y - prevY || 1);
          if (Number.isFinite(root) && (roots.length === 0 || Math.abs(root - roots[roots.length - 1]) > dx * 2)) {
            roots.push(root);
          }
        }
        const sx = toSvgX(x);
        const sy = toSvgY(y);
        if (sy > -H * 2 && sy < H * 3) {
          current.push(`${current.length === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`);
        } else if (current.length > 1) {
          paths.push(current.join(' '));
          current = [];
        }
        prevY = y;
        prevX = x;
      }
      if (current.length > 1) paths.push(current.join(' '));
      return { ...curve, paths, roots: roots.slice(0, 8), error: paths.length === 0 ? err : null };
    });
  }, [curves, xMin, xMax, yMin, yMax, angleUnit]);

  // Derivative overlay for curve 1
  const derivPath = useMemo(() => {
    if (!showDeriv || !curves[0]?.expr.trim()) return '';
    const samples = 220;
    const dx = (xMax - xMin) / samples;
    const segs: string[] = [];
    let cur: string[] = [];
    let prevY: number | null = null;
    for (let i = 0; i <= samples; i++) {
      const x = xMin + i * dx;
      const d = derivAt(curves[0].expr, x);
      if (d === null || !Number.isFinite(d) || (prevY !== null && Math.abs(d - prevY) > (yMax - yMin) * 2.5)) {
        if (cur.length > 1) segs.push(cur.join(' '));
        cur = [];
        prevY = null;
        continue;
      }
      const sy = toSvgY(d);
      if (sy > -H && sy < H * 2) {
        cur.push(`${cur.length === 0 ? 'M' : 'L'}${toSvgX(x).toFixed(1)},${sy.toFixed(1)}`);
      }
      prevY = d;
    }
    if (cur.length > 1) segs.push(cur.join(' '));
    return segs.join(' ');
  }, [showDeriv, curves, xMin, xMax, yMin, yMax, angleUnit]);

  // Definite integral shaded polygon + Simpson area for curve 1
  const integralData = useMemo(() => {
    if (!showIntegral || !curves[0]?.expr.trim()) return null;
    const a = Math.min(intA, intB);
    const b = Math.max(intA, intB);
    if (a === b) return { path: '', area: 0 };
    const n = 100;
    const h = (b - a) / n;
    const pts: string[] = [`M${toSvgX(a).toFixed(1)},${toSvgY(0).toFixed(1)}`];
    let acc = 0;
    for (let i = 0; i <= n; i++) {
      const x = a + i * h;
      const y = evalAt(curves[0].expr, x);
      if (y === null) return null;
      pts.push(`L${toSvgX(x).toFixed(1)},${toSvgY(y).toFixed(1)}`);
      acc += (i === 0 || i === n ? 1 : i % 2 === 0 ? 2 : 4) * y;
    }
    pts.push(`L${toSvgX(b).toFixed(1)},${toSvgY(0).toFixed(1)} Z`);
    const area = (h / 3) * acc * (intB < intA ? -1 : 1);
    return { path: pts.join(' '), area };
  }, [showIntegral, curves, intA, intB, xMin, xMax, yMin, yMax, angleUnit]);

  const tableRows = useMemo(() => {
    const step = (xMax - xMin) / 10;
    return Array.from({ length: 11 }, (_, i) => {
      const x = Number((xMin + i * step).toFixed(2));
      const vals = curves.map((c) => {
        const v = evalAt(c.expr, x);
        return v !== null ? formatCalculatorNumber(v) : '—';
      });
      const d1 = curves[0]?.expr.trim() ? derivAt(curves[0].expr, x) : null;
      return { x, vals, d1: d1 !== null ? formatCalculatorNumber(d1) : '—' };
    });
  }, [curves, xMin, xMax, angleUnit]);

  const zoom = (factor: number) => {
    const cx = (xMin + xMax) / 2;
    const cy = (yMin + yMax) / 2;
    const hx = ((xMax - xMin) / 2) * factor;
    const hy = ((yMax - yMin) / 2) * factor;
    setXMin(Number((cx - hx).toFixed(3)));
    setXMax(Number((cx + hx).toFixed(3)));
    setYMin(Number((cy - hy).toFixed(3)));
    setYMax(Number((cy + hy).toFixed(3)));
  };

  const resetView = () => {
    setXMin(-10);
    setXMax(10);
    setYMin(-6);
    setYMax(6);
    setTraceX(null);
  };

  const exportSvg = () => {
    const el = document.getElementById('smax-graph-svg');
    if (!el) return;
    const blob = new Blob([el.outerHTML], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'graph-plot.svg';
    a.click();
    URL.revokeObjectURL(url);
  };

  const axisX = toSvgY(0);
  const axisY = toSvgX(0);

  return (
    <div className="space-y-3" dir={isAr ? 'rtl' : 'ltr'}>
      {/* Presets */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {PRESETS.map((p) => (
          <button
            key={p.labelEn}
            type="button"
            onClick={() =>
              setCurves(
                p.exprs.map((expr, i) => ({
                  id: i + 1,
                  expr,
                  color: CURVE_COLORS[i % CURVE_COLORS.length],
                }))
              )
            }
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap bg-slate-100 dark:bg-zinc-800 hover:bg-sky-500/15 hover:text-sky-600 dark:hover:text-sky-300 cursor-pointer"
          >
            {isAr ? p.labelAr : p.labelEn}
          </button>
        ))}
      </div>

      {/* Curve inputs */}
      <div className="space-y-2">
        {curves.map((c, idx) => (
          <div key={c.id} className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
            <span dir="ltr" className="text-xs font-mono-tabular font-semibold text-slate-500 shrink-0">
              f{idx + 1}(x) =
            </span>
            <input
              dir="ltr"
              type="text"
              value={c.expr}
              onChange={(e) =>
                setCurves((prev) =>
                  prev.map((item) => (item.id === c.id ? { ...item, expr: e.target.value } : item))
                )
              }
              placeholder="x^2 - 4"
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono-tabular text-xs sm:text-sm"
            />
            {curves.length > 1 && (
              <button
                type="button"
                onClick={() => setCurves((prev) => prev.filter((item) => item.id !== c.id))}
                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {curves.length < 5 && (
              <button
                type="button"
                onClick={() =>
                  setCurves((prev) => [
                    ...prev,
                    { id: Date.now(), expr: '', color: CURVE_COLORS[prev.length % CURVE_COLORS.length] },
                  ])
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isAr ? 'دالة' : 'Curve'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowDeriv((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-mono-tabular cursor-pointer ${
                showDeriv ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold' : 'border-slate-300 dark:border-zinc-700'
              }`}
            >
              f₁&apos;(x)
            </button>
            <button
              type="button"
              onClick={() => setShowIntegral((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-mono-tabular cursor-pointer ${
                showIntegral ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold' : 'border-slate-300 dark:border-zinc-700'
              }`}
            >
              ∫f₁
            </button>
            <button
              type="button"
              onClick={() => setShowTable((v) => !v)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 text-xs cursor-pointer"
            >
              {showTable ? (isAr ? 'إخفاء الجدول' : 'Hide table') : isAr ? 'الجدول' : 'Table'}
            </button>
          </div>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => zoom(0.7)} className="p-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 cursor-pointer" title="Zoom In">
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => zoom(1.4)} className="p-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 cursor-pointer" title="Zoom Out">
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={resetView} className="p-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 cursor-pointer" title="Reset">
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={exportSvg} className="p-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 cursor-pointer" title="Export SVG">
              <Download className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Definite Integral Bounds */}
      {showIntegral && (
        <div className="flex flex-wrap items-center gap-3 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-mono-tabular">
          <label className="flex items-center gap-1.5">
            <span>a =</span>
            <input type="number" step="0.5" value={intA} onChange={(e) => setIntA(Number(e.target.value))} className="w-16 px-1.5 py-0.5 rounded border border-emerald-500/40 bg-white dark:bg-zinc-900" />
          </label>
          <label className="flex items-center gap-1.5">
            <span>b =</span>
            <input type="number" step="0.5" value={intB} onChange={(e) => setIntB(Number(e.target.value))} className="w-16 px-1.5 py-0.5 rounded border border-emerald-500/40 bg-white dark:bg-zinc-900" />
          </label>
          <span className="font-bold text-emerald-700 dark:text-emerald-300" dir="ltr">
            ∫f₁(x)dx ≈ {integralData ? formatCalculatorNumber(integralData.area) : '—'}
          </span>
        </div>
      )}

      {/* SVG Plot */}
      <div className="rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 overflow-hidden" dir="ltr">
        <svg
          id="smax-graph-svg"
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto block touch-none select-none cursor-crosshair"
          onPointerMove={(e) => {
            if (e.buttons === 0 && e.pointerType === 'mouse') {
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = (e.clientX - rect.left) / rect.width;
              setTraceX(Number((xMin + ratio * (xMax - xMin)).toFixed(3)));
            }
          }}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = (e.clientX - rect.left) / rect.width;
            setTraceX(Number((xMin + ratio * (xMax - xMin)).toFixed(3)));
          }}
          onPointerLeave={() => setTraceX(null)}
        >
          {/* Grid */}
          {Array.from({ length: 11 }, (_, i) => {
            const gx = (i / 10) * W;
            const gy = (i / 10) * H;
            return (
              <g key={i}>
                <line x1={gx} y1={0} x2={gx} y2={H} stroke="currentColor" className="text-slate-200 dark:text-zinc-800" strokeWidth="1" />
                <line x1={0} y1={gy} x2={W} y2={gy} stroke="currentColor" className="text-slate-200 dark:text-zinc-800" strokeWidth="1" />
              </g>
            );
          })}

          {/* Axes */}
          {axisX >= 0 && axisX <= H && (
            <line x1={0} y1={axisX} x2={W} y2={axisX} stroke="currentColor" className="text-slate-500" strokeWidth="1.5" />
          )}
          {axisY >= 0 && axisY <= W && (
            <line x1={axisY} y1={0} x2={axisY} y2={H} stroke="currentColor" className="text-slate-500" strokeWidth="1.5" />
          )}

          {/* Shaded integral */}
          {showIntegral && integralData?.path && (
            <path d={integralData.path} fill="#10b981" fillOpacity="0.22" stroke="none" />
          )}

          {/* Derivative curve */}
          {showDeriv && derivPath && (
            <path
              d={derivPath}
              fill="none"
              stroke="#d97706"
              strokeWidth="1.6"
              strokeDasharray="5 4"
            />
          )}

          {/* Main curves */}
          {plotted.map((curve) =>
            curve.paths.map((d, pIdx) => (
              <path
                key={`${curve.id}-${pIdx}`}
                d={d}
                fill="none"
                stroke={curve.color}
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))
          )}

          {/* Root markers for curve 1 */}
          {plotted[0]?.roots.map((r, i) => (
            <circle
              key={`r-${i}`}
              cx={toSvgX(r)}
              cy={toSvgY(0)}
              r="3.5"
              fill="#0284c7"
              stroke="#ffffff"
              strokeWidth="1.5"
            />
          ))}

          {/* Trace line */}
          {traceX !== null && (
            <line
              x1={toSvgX(traceX)}
              y1={0}
              x2={toSvgX(traceX)}
              y2={H}
              stroke="#64748b"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
          )}
        </svg>
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-[11px] font-mono-tabular bg-slate-50 dark:bg-zinc-900 border-t border-slate-200 dark:border-zinc-800">
          <span>
            X:[{xMin},{xMax}] · Y:[{yMin},{yMax}] · {angleUnit}
          </span>
          {traceX !== null && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold">x={traceX}</span>
              {curves.map((c, idx) => {
                const v = evalAt(c.expr, traceX);
                return (
                  <span key={c.id} style={{ color: c.color }}>
                    f{idx + 1}={v !== null ? formatCalculatorNumber(v) : '—'}
                  </span>
                );
              })}
              {showDeriv && curves[0]?.expr && (
                <span className="text-amber-600">
                  f₁&apos;={(() => {
                    const d = derivAt(curves[0].expr, traceX);
                    return d !== null ? formatCalculatorNumber(d) : '—';
                  })()}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Detected roots of f1 */}
      {plotted[0] && plotted[0].roots.length > 0 && (
        <div className="text-[11px] font-mono-tabular text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-sans font-bold text-slate-500">
            {isAr ? 'جذور f₁(x) المرصودة:' : 'Detected roots of f₁(x):'}
          </span>
          {plotted[0].roots.map((r, i) => (
            <span key={i} className="text-sky-600 dark:text-sky-400 font-semibold">
              x ≈ {Number(r.toFixed(3))}
            </span>
          ))}
        </div>
      )}

      {/* Range Controls */}
      <div className="grid grid-cols-4 gap-2 text-xs" dir="ltr">
        {[
          { label: 'X min', val: xMin, set: setXMin },
          { label: 'X max', val: xMax, set: setXMax },
          { label: 'Y min', val: yMin, set: setYMin },
          { label: 'Y max', val: yMax, set: setYMax },
        ].map((f) => (
          <label key={f.label} className="space-y-1">
            <span className="text-[10px] text-slate-500 block">{f.label}</span>
            <input
              type="number"
              value={f.val}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isFinite(n)) f.set(n);
              }}
              className="w-full px-2 py-1 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono-tabular"
            />
          </label>
        ))}
      </div>

      {/* Value Table */}
      {showTable && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-zinc-800" dir="ltr">
          <table className="w-full text-xs font-mono-tabular">
            <thead className="bg-slate-100 dark:bg-zinc-800">
              <tr>
                <th className="px-2.5 py-1.5 text-left">x</th>
                {curves.map((c, idx) => (
                  <th key={c.id} className="px-2.5 py-1.5 text-left" style={{ color: c.color }}>
                    f{idx + 1}(x)
                  </th>
                ))}
                <th className="px-2.5 py-1.5 text-left text-amber-600">f₁&apos;(x)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-zinc-800">
              {tableRows.map((row) => (
                <tr key={row.x}>
                  <td className="px-2.5 py-1 font-semibold">{row.x}</td>
                  {row.vals.map((v, i) => (
                    <td key={i} className="px-2.5 py-1">{v}</td>
                  ))}
                  <td className="px-2.5 py-1 text-amber-700 dark:text-amber-300">{row.d1}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
