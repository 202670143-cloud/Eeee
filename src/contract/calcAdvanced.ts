import {
  type AngleUnit,
  type EvaluateOptions,
  evaluateExpression,
  factorial,
  fromRadians,
  toRadians,
} from './calculator.ts';

// ── Exact Fraction Conversion (Continued Fractions) ──────────────────────

export interface FractionResult {
  numerator: number;
  denominator: number;
  sign: 1 | -1;
  whole: number;
  remainder: number;
  isExact: boolean;
  isInteger: boolean;
}

export function decimalToFraction(
  value: number,
  maxDenominator = 1_000_000,
  tolerance = 1e-11
): FractionResult | null {
  if (!Number.isFinite(value)) return null;
  if (Math.abs(value) > 1e9) return null;

  const sign: 1 | -1 = value < 0 ? -1 : 1;
  const x0 = Math.abs(value);

  if (Math.abs(x0 - Math.round(x0)) < tolerance * Math.max(1, x0)) {
    const n = Math.round(x0);
    return {
      numerator: n,
      denominator: 1,
      sign: n === 0 ? 1 : sign,
      whole: n,
      remainder: 0,
      isExact: true,
      isInteger: true,
    };
  }

  let h1 = 1;
  let h2 = 0;
  let k1 = 0;
  let k2 = 1;
  let b = x0;
  let iter = 0;

  while (iter++ < 64) {
    const a = Math.floor(b);
    const auxH = h1;
    h1 = a * h1 + h2;
    h2 = auxH;
    const auxK = k1;
    k1 = a * k1 + k2;
    k2 = auxK;

    if (k1 > maxDenominator) break;
    if (Math.abs(x0 - h1 / k1) <= tolerance * Math.max(x0, 1e-12)) {
      const whole = Math.floor(h1 / k1);
      const remainder = h1 % k1;
      return {
        numerator: h1,
        denominator: k1,
        sign,
        whole,
        remainder,
        isExact: true,
        isInteger: k1 === 1,
      };
    }

    const frac = b - a;
    if (Math.abs(frac) < 1e-14) break;
    b = 1 / frac;
  }

  return null;
}

export function formatFractionString(
  frac: FractionResult,
  mode: 'improper' | 'mixed' = 'improper'
): string {
  const s = frac.sign < 0 ? '-' : '';
  if (frac.isInteger || frac.denominator === 1) return `${s}${frac.numerator}`;
  if (mode === 'mixed' && frac.whole > 0) {
    return `${s}${frac.whole} ${frac.remainder}/${frac.denominator}`;
  }
  return `${s}${frac.numerator}/${frac.denominator}`;
}

// ── Degrees / Minutes / Seconds (DMS) ────────────────────────────────────

export interface DmsParts {
  sign: 1 | -1;
  degrees: number;
  minutes: number;
  seconds: number;
  formatted: string;
}

export function decimalToDms(decimalDeg: number): DmsParts {
  const sign: 1 | -1 = decimalDeg < 0 ? -1 : 1;
  const abs = Math.abs(decimalDeg);
  let degrees = Math.floor(abs);
  const minFloat = (abs - degrees) * 60;
  let minutes = Math.floor(minFloat);
  let seconds = Number(((minFloat - minutes) * 60).toFixed(2));
  if (seconds >= 60) {
    seconds = 0;
    minutes += 1;
  }
  if (minutes >= 60) {
    minutes = 0;
    degrees += 1;
  }
  const s = sign < 0 ? '-' : '';
  return {
    sign,
    degrees,
    minutes,
    seconds,
    formatted: `${s}${degrees}° ${minutes}' ${seconds}"`,
  };
}

// ── Prime Factorization (FACT) ───────────────────────────────────────────

export interface PrimeFactor {
  prime: number;
  exponent: number;
}

export function primeFactorize(raw: number): {
  factors: PrimeFactor[];
  formatted: string;
} | null {
  if (!Number.isInteger(raw) || raw < 2 || raw > 1e12) return null;
  let n = raw;
  const factors: PrimeFactor[] = [];

  for (let d = 2; d * d <= n; d === 2 ? d++ : (d += 2)) {
    let count = 0;
    while (n % d === 0) {
      n /= d;
      count++;
    }
    if (count > 0) {
      factors.push({ prime: d, exponent: count });
    }
  }
  if (n > 1) factors.push({ prime: n, exponent: 1 });

  const formatted = factors
    .map((f) => (f.exponent === 1 ? `${f.prime}` : `${f.prime}^${f.exponent}`))
    .join(' × ');
  return { factors, formatted };
}

// ── Numerical Calculus & Equation Solver ─────────────────────────────────

export function solveEquation(
  equationOrExpr: string,
  guess = 1,
  variable: string = 'x',
  options: EvaluateOptions = {}
): { ok: true; root: number; residual: number; iterations: number } | { ok: false; error: string } {
  const parts = equationOrExpr.split('=');
  if (parts.length > 2) {
    return { ok: false, error: 'اكتب معادلة بعلامة مساواة واحدة فقط' };
  }
  const exprStr =
    parts.length === 2 ? `(${parts[0].trim()}) - (${parts[1].trim()})` : equationOrExpr.trim();
  if (!exprStr) return { ok: false, error: 'أدخل المعادلة أولًا' };

  const f = (x: number): number | null => {
    const res = evaluateExpression(exprStr, {
      ...options,
      vars: { ...(options.vars ?? {}), [variable]: x },
    });
    return res.ok ? res.value : null;
  };

  let x = guess;
  for (let iter = 1; iter <= 80; iter++) {
    const fx = f(x);
    if (fx === null || !Number.isFinite(fx)) break;
    if (Math.abs(fx) < 1e-10) {
      return { ok: true, root: Number(x.toPrecision(10)), residual: fx, iterations: iter };
    }
    const h = Math.max(1e-7, Math.abs(x) * 1e-7);
    const fPlus = f(x + h);
    const fMinus = f(x - h);
    if (fPlus === null || fMinus === null) break;
    const df = (fPlus - fMinus) / (2 * h);
    if (Math.abs(df) < 1e-14) {
      x += 0.37;
      continue;
    }
    const nextX = x - fx / df;
    if (!Number.isFinite(nextX)) break;
    if (Math.abs(nextX - x) < 1e-11) {
      const fFinal = f(nextX) ?? 0;
      if (Math.abs(fFinal) < 1e-6) {
        return { ok: true, root: Number(nextX.toPrecision(10)), residual: fFinal, iterations: iter };
      }
      break;
    }
    x = nextX;
  }

  // Fallback bisection scan around guess
  const offsets = [0.5, 1, 2, 5, 10, 25, 100];
  for (const span of offsets) {
    let a = guess - span;
    let b = guess + span;
    const fa = f(a);
    const fb = f(b);
    if (fa !== null && fb !== null && fa * fb <= 0) {
      for (let i = 0; i < 100; i++) {
        const mid = (a + b) / 2;
        const fm = f(mid);
        if (fm === null) break;
        if (Math.abs(fm) < 1e-10 || Math.abs(b - a) < 1e-12) {
          return { ok: true, root: Number(mid.toPrecision(10)), residual: fm, iterations: i + 1 };
        }
        const curFa = f(a);
        if (curFa !== null && curFa * fm <= 0) b = mid;
        else a = mid;
      }
    }
  }

  return { ok: false, error: 'تعذّر إيجاد جذر قريب من القيمة الابتدائية' };
}

export function polToRect(r: number, theta: number, unit: AngleUnit = 'DEG'): { x: number; y: number } {
  const rad = toRadians(theta, unit);
  return { x: r * Math.cos(rad), y: r * Math.sin(rad) };
}

export function rectToPol(x: number, y: number, unit: AngleUnit = 'DEG'): { r: number; theta: number } {
  return { r: Math.hypot(x, y), theta: fromRadians(Math.atan2(y, x), unit) };
}

// ── Complex Numbers (CMPLX) ──────────────────────────────────────────────

export interface Complex {
  re: number;
  im: number;
}

export const complexOps = {
  add: (a: Complex, b: Complex): Complex => ({ re: a.re + b.re, im: a.im + b.im }),
  sub: (a: Complex, b: Complex): Complex => ({ re: a.re - b.re, im: a.im - b.im }),
  mul: (a: Complex, b: Complex): Complex => ({
    re: a.re * b.re - a.im * b.im,
    im: a.re * b.im + a.im * b.re,
  }),
  div: (a: Complex, b: Complex): Complex => {
    const denom = b.re * b.re + b.im * b.im;
    if (denom === 0) throw new Error('قسمة على صفر');
    return {
      re: (a.re * b.re + a.im * b.im) / denom,
      im: (a.im * b.re - a.re * b.im) / denom,
    };
  },
  conj: (a: Complex): Complex => ({ re: a.re, im: -a.im }),
  abs: (a: Complex): number => Math.hypot(a.re, a.im),
  arg: (a: Complex, unit: AngleUnit = 'DEG'): number => fromRadians(Math.atan2(a.im, a.re), unit),
  format: (c: Complex): string => {
    const re = Math.abs(c.re) < 1e-12 ? 0 : Number(c.re.toPrecision(8));
    const im = Math.abs(c.im) < 1e-12 ? 0 : Number(c.im.toPrecision(8));
    if (im === 0) return String(re);
    if (re === 0) return im === 1 ? 'i' : im === -1 ? '-i' : `${im}i`;
    const sign = im > 0 ? ' + ' : ' − ';
    const absIm = Math.abs(im);
    return `${re}${sign}${absIm === 1 ? '' : absIm}i`;
  },
  toPolar: (a: Complex, unit: AngleUnit = 'DEG'): { r: number; theta: number } => ({
    r: Math.hypot(a.re, a.im),
    theta: fromRadians(Math.atan2(a.im, a.re), unit),
  }),
  pow: (a: Complex, n: number): Complex => {
    const r = Math.hypot(a.re, a.im);
    if (r === 0) return { re: n === 0 ? 1 : 0, im: 0 };
    const theta = Math.atan2(a.im, a.re);
    const rn = Math.pow(r, n);
    return { re: rn * Math.cos(n * theta), im: rn * Math.sin(n * theta) };
  },
  sqrt: (a: Complex): Complex => complexOps.pow(a, 0.5),
  exp: (a: Complex): Complex => {
    const ea = Math.exp(a.re);
    return { re: ea * Math.cos(a.im), im: ea * Math.sin(a.im) };
  },
};

// ── Matrix Operations (MATRIX: up to 4×4) ────────────────────────────────

export type Matrix = number[][];

export const matrixOps = {
  add: (a: Matrix, b: Matrix): Matrix => {
    if (a.length !== b.length || a[0].length !== b[0].length) {
      throw new Error('أبعاد المصفوفتين غير متطابقة');
    }
    return a.map((row, i) => row.map((v, j) => v + b[i][j]));
  },
  sub: (a: Matrix, b: Matrix): Matrix => {
    if (a.length !== b.length || a[0].length !== b[0].length) {
      throw new Error('أبعاد المصفوفتين غير متطابقة');
    }
    return a.map((row, i) => row.map((v, j) => v - b[i][j]));
  },
  mul: (a: Matrix, b: Matrix): Matrix => {
    if (a[0].length !== b.length) {
      throw new Error('عدد أعمدة A يجب أن يساوي عدد صفوف B');
    }
    return a.map((row) =>
      b[0].map((_, j) => row.reduce((sum, v, k) => sum + v * b[k][j], 0))
    );
  },
  transpose: (a: Matrix): Matrix => a[0].map((_, j) => a.map((row) => row[j])),
  trace: (a: Matrix): number => {
    if (a.length !== a[0].length) throw new Error('المصفوفة يجب أن تكون مربعة');
    return a.reduce((s, row, i) => s + row[i], 0);
  },
  det: (a: Matrix): number => {
    const n = a.length;
    if (n !== a[0].length) throw new Error('المحدد للمصفوفات المربعة فقط');
    if (n === 1) return a[0][0];
    if (n === 2) return a[0][0] * a[1][1] - a[0][1] * a[1][0];
    let total = 0;
    for (let j = 0; j < n; j++) {
      const minor = a.slice(1).map((row) => row.filter((_, col) => col !== j));
      total += (j % 2 === 0 ? 1 : -1) * a[0][j] * matrixOps.det(minor);
    }
    return total;
  },
  inverse: (a: Matrix): Matrix => {
    const n = a.length;
    if (n !== a[0].length) throw new Error('المعكوس للمصفوفات المربعة فقط');
    const aug = a.map((row, i) => [
      ...row,
      ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
    ]);
    for (let col = 0; col < n; col++) {
      let pivotRow = col;
      for (let r = col + 1; r < n; r++) {
        if (Math.abs(aug[r][col]) > Math.abs(aug[pivotRow][col])) pivotRow = r;
      }
      if (Math.abs(aug[pivotRow][col]) < 1e-12) {
        throw new Error('المصفوفة مفردة (المحدد = 0) وليس لها معكوس');
      }
      [aug[col], aug[pivotRow]] = [aug[pivotRow], aug[col]];
      const pivot = aug[col][col];
      for (let j = 0; j < 2 * n; j++) aug[col][j] /= pivot;
      for (let r = 0; r < n; r++) {
        if (r === col) continue;
        const factor = aug[r][col];
        for (let j = 0; j < 2 * n; j++) aug[r][j] -= factor * aug[col][j];
      }
    }
    return aug.map((row) => row.slice(n).map((v) => (Math.abs(v) < 1e-12 ? 0 : Number(v.toPrecision(8)))));
  },
  scalarMul: (a: Matrix, k: number): Matrix => a.map((row) => row.map((v) => v * k)),
  power: (a: Matrix, exp: number): Matrix => {
    const n = a.length;
    if (n !== a[0].length) throw new Error('الرفع للأس للمصفوفات المربعة فقط');
    if (!Number.isInteger(exp) || exp < 0 || exp > 12) throw new Error('اختر أسًّا صحيحًا بين 0 و 12');
    let res: Matrix = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
    for (let p = 0; p < exp; p++) res = matrixOps.mul(res, a);
    return res;
  },
  rref: (a: Matrix): Matrix => {
    const rows = a.length;
    const cols = a[0].length;
    const mat = a.map((r) => [...r]);
    let lead = 0;
    for (let r = 0; r < rows && lead < cols; r++) {
      let i = r;
      while (Math.abs(mat[i][lead]) < 1e-12) {
        i++;
        if (i === rows) {
          i = r;
          lead++;
          if (lead === cols) return mat.map((row) => row.map((v) => (Math.abs(v) < 1e-10 ? 0 : Number(v.toPrecision(8)))));
        }
      }
      [mat[i], mat[r]] = [mat[r], mat[i]];
      const lv = mat[r][lead];
      mat[r] = mat[r].map((v) => v / lv);
      for (let j = 0; j < rows; j++) {
        if (j !== r) {
          const factor = mat[j][lead];
          mat[j] = mat[j].map((v, c) => v - factor * mat[r][c]);
        }
      }
      lead++;
    }
    return mat.map((row) => row.map((v) => (Math.abs(v) < 1e-10 ? 0 : Number(v.toPrecision(8)))));
  },
  rank: (a: Matrix): number => {
    const r = matrixOps.rref(a);
    return r.filter((row) => row.some((v) => Math.abs(v) > 1e-9)).length;
  },
  eigen2x2: (a: Matrix): [Complex, Complex] => {
    if (a.length !== 2 || a[0].length !== 2) throw new Error('حساب القيم الذاتية متاح هنا للمصفوفات 2×2');
    const tr = a[0][0] + a[1][1];
    const det = a[0][0] * a[1][1] - a[0][1] * a[1][0];
    const disc = tr * tr - 4 * det;
    if (disc >= 0) {
      const sd = Math.sqrt(disc);
      return [
        { re: (tr + sd) / 2, im: 0 },
        { re: (tr - sd) / 2, im: 0 },
      ];
    }
    const sd = Math.sqrt(-disc);
    return [
      { re: tr / 2, im: sd / 2 },
      { re: tr / 2, im: -sd / 2 },
    ];
  },
};

// ── Vector Operations (VECTOR: 3D) ───────────────────────────────────────

export type Vec3 = [number, number, number];

export const vectorOps = {
  add: (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot: (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a: Vec3, b: Vec3): Vec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ],
  mag: (a: Vec3): number => Math.hypot(a[0], a[1], a[2]),
  normalize: (a: Vec3): Vec3 => {
    const m = Math.hypot(a[0], a[1], a[2]);
    if (m === 0) throw new Error('المتجه الصفري ليس له اتجاه');
    return [a[0] / m, a[1] / m, a[2] / m];
  },
  angle: (a: Vec3, b: Vec3, unit: AngleUnit = 'DEG'): number => {
    const denom = vectorOps.mag(a) * vectorOps.mag(b);
    if (denom === 0) throw new Error('المتجه الصفري');
    const cosVal = Math.max(-1, Math.min(1, vectorOps.dot(a, b) / denom));
    return fromRadians(Math.acos(cosVal), unit);
  },
  project: (a: Vec3, b: Vec3): Vec3 => {
    const bDot = vectorOps.dot(b, b);
    if (bDot === 0) throw new Error('لا يمكن الإسقاط على متجه صفري');
    const k = vectorOps.dot(a, b) / bDot;
    return [b[0] * k, b[1] * k, b[2] * k];
  },
  scalarTriple: (a: Vec3, b: Vec3, c: Vec3): number => vectorOps.dot(a, vectorOps.cross(b, c)),
};

// ── Statistics (STAT) ────────────────────────────────────────────────────

export interface StatsSummary {
  n: number;
  sum: number;
  sumSq: number;
  mean: number;
  median: number;
  mode: number[];
  min: number;
  max: number;
  range: number;
  q1: number;
  q3: number;
  iqr: number;
  geometricMean: number | null;
  harmonicMean: number | null;
  skewness: number | null;
  variancePop: number;
  varianceSample: number;
  stdDevPop: number;
  stdDevSample: number;
}

function percentileSorted(sorted: number[], p: number): number {
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export function computeStats(values: number[]): StatsSummary | null {
  const clean = values.filter((v) => Number.isFinite(v));
  const n = clean.length;
  if (n === 0) return null;
  const sorted = [...clean].sort((a, b) => a - b);
  const sum = clean.reduce((a, b) => a + b, 0);
  const sumSq = clean.reduce((a, b) => a + b * b, 0);
  const mean = sum / n;
  const median =
    n % 2 === 1 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
  const q1 = percentileSorted(sorted, 0.25);
  const q3 = percentileSorted(sorted, 0.75);
  const iqr = q3 - q1;

  const freq = new Map<number, number>();
  let maxFreq = 0;
  for (const v of clean) {
    const c = (freq.get(v) ?? 0) + 1;
    freq.set(v, c);
    if (c > maxFreq) maxFreq = c;
  }
  const mode =
    maxFreq > 1
      ? Array.from(freq.entries())
          .filter(([, c]) => c === maxFreq)
          .map(([v]) => v)
      : [];

  const variancePop = clean.reduce((a, b) => a + (b - mean) ** 2, 0) / n;
  const varianceSample = n > 1 ? clean.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1) : 0;
  const stdDevPop = Math.sqrt(variancePop);
  const stdDevSample = Math.sqrt(varianceSample);

  const allPositive = clean.every((v) => v > 0);
  const geometricMean = allPositive
    ? Math.exp(clean.reduce((a, b) => a + Math.log(b), 0) / n)
    : null;
  const noZero = clean.every((v) => v !== 0);
  const harmonicMean = noZero ? n / clean.reduce((a, b) => a + 1 / b, 0) : null;
  const skewness =
    n >= 3 && stdDevPop > 0
      ? clean.reduce((a, b) => a + Math.pow((b - mean) / stdDevPop, 3), 0) / n
      : null;

  return {
    n,
    sum,
    sumSq,
    mean,
    median,
    mode,
    min: sorted[0],
    max: sorted[n - 1],
    range: sorted[n - 1] - sorted[0],
    q1,
    q3,
    iqr,
    geometricMean,
    harmonicMean,
    skewness,
    variancePop,
    varianceSample,
    stdDevPop,
    stdDevSample,
  };
}

export interface LinearRegressionResult {
  n: number;
  slope: number;
  intercept: number;
  r: number;
  r2: number;
  meanX: number;
  meanY: number;
  predict: (x: number) => number;
}

export function linearRegression(points: Array<{ x: number; y: number }>): LinearRegressionResult | null {
  const clean = points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  const n = clean.length;
  if (n < 2) return null;
  const sumX = clean.reduce((a, p) => a + p.x, 0);
  const sumY = clean.reduce((a, p) => a + p.y, 0);
  const meanX = sumX / n;
  const meanY = sumY / n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const p of clean) {
    const dx = p.x - meanX;
    const dy = p.y - meanY;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  if (sxx === 0) return null;
  const slope = sxy / sxx;
  const intercept = meanY - slope * meanX;
  const r = syy === 0 ? 1 : sxy / Math.sqrt(sxx * syy);
  return {
    n,
    slope,
    intercept,
    r,
    r2: r * r,
    meanX,
    meanY,
    predict: (x: number) => slope * x + intercept,
  };
}

export function histogramBins(
  values: number[],
  binCount = 6
): Array<{ from: number; to: number; count: number }> {
  const clean = values.filter((v) => Number.isFinite(v));
  if (clean.length === 0) return [];
  const min = Math.min(...clean);
  const max = Math.max(...clean);
  if (min === max) return [{ from: min, to: max, count: clean.length }];
  const bins = Math.max(2, Math.min(12, Math.round(binCount)));
  const width = (max - min) / bins;
  const out = Array.from({ length: bins }, (_, i) => ({
    from: min + i * width,
    to: min + (i + 1) * width,
    count: 0,
  }));
  for (const v of clean) {
    const idx = Math.min(bins - 1, Math.floor((v - min) / width));
    out[idx].count++;
  }
  return out;
}

// ── Probability Distributions (DISTR) ────────────────────────────────────

function erfApprox(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t) *
      Math.exp(-ax * ax);
  return sign * y;
}

function gammaLanczos(z: number): number {
  const p = [
    676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gammaLanczos(1 - z));
  const zm = z - 1;
  let x = 0.99999999999980993;
  for (let i = 0; i < p.length; i++) x += p[i] / (zm + i + 1);
  const t = zm + p.length - 0.5;
  return Math.sqrt(2 * Math.PI) * Math.pow(t, zm + 0.5) * Math.exp(-t) * x;
}

/** Peter John Acklam rational approximation for inverse standard normal CDF. */
function inverseStandardNormal(p: number): number {
  if (p <= 0 || p >= 1) throw new Error('الاحتمال p يجب أن يكون بين 0 و 1');
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const plow = 0.02425;
  const phigh = 1 - plow;
  if (p < plow) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p <= phigh) {
    const q = p - 0.5;
    const r = q * q;
    return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  const q = Math.sqrt(-2 * Math.log(1 - p));
  return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
}

export const distributions = {
  normalPdf: (x: number, mu = 0, sigma = 1): number => {
    if (sigma <= 0) throw new Error('الانحراف المعياري يجب أن يكون موجبًا');
    const z = (x - mu) / sigma;
    return Math.exp(-0.5 * z * z) / (sigma * Math.sqrt(2 * Math.PI));
  },
  normalCdf: (x: number, mu = 0, sigma = 1): number => {
    if (sigma <= 0) throw new Error('الانحراف المعياري يجب أن يكون موجبًا');
    return 0.5 * (1 + erfApprox((x - mu) / (sigma * Math.SQRT2)));
  },
  normalInv: (p: number, mu = 0, sigma = 1): number => {
    if (sigma <= 0) throw new Error('الانحراف المعياري يجب أن يكون موجبًا');
    return mu + sigma * inverseStandardNormal(p);
  },
  binomialPmf: (k: number, n: number, p: number): number => {
    if (!Number.isInteger(k) || !Number.isInteger(n) || n < 0 || k < 0 || k > n || p < 0 || p > 1) {
      throw new Error('قيم التوزيع ذي الحدين غير صالحة');
    }
    const comb = factorial(n) / (factorial(k) * factorial(n - k));
    return comb * Math.pow(p, k) * Math.pow(1 - p, n - k);
  },
  poissonPmf: (k: number, lambda: number): number => {
    if (!Number.isInteger(k) || k < 0 || lambda < 0) {
      throw new Error('قيم توزيع بواسون غير صالحة');
    }
    return (Math.pow(lambda, k) * Math.exp(-lambda)) / factorial(k);
  },
  exponentialPdf: (x: number, lambda: number): number => {
    if (lambda <= 0) throw new Error('المعامل λ يجب أن يكون موجبًا');
    return x < 0 ? 0 : lambda * Math.exp(-lambda * x);
  },
  exponentialCdf: (x: number, lambda: number): number => {
    if (lambda <= 0) throw new Error('المعامل λ يجب أن يكون موجبًا');
    return x < 0 ? 0 : 1 - Math.exp(-lambda * x);
  },
  geometricPmf: (k: number, p: number): number => {
    if (!Number.isInteger(k) || k < 1 || p <= 0 || p > 1) {
      throw new Error('أدخل k ≥ 1 و 0 < p ≤ 1');
    }
    return Math.pow(1 - p, k - 1) * p;
  },
  geometricCdf: (k: number, p: number): number => {
    if (!Number.isInteger(k) || k < 1 || p <= 0 || p > 1) {
      throw new Error('أدخل k ≥ 1 و 0 < p ≤ 1');
    }
    return 1 - Math.pow(1 - p, k);
  },
  studentTPdf: (t: number, df: number): number => {
    if (df <= 0) throw new Error('درجات الحرية يجب أن تكون موجبة');
    const c = gammaLanczos((df + 1) / 2) / (Math.sqrt(df * Math.PI) * gammaLanczos(df / 2));
    return c * Math.pow(1 + (t * t) / df, -(df + 1) / 2);
  },
  chiSquarePdf: (x: number, k: number): number => {
    if (k <= 0) throw new Error('درجات الحرية يجب أن تكون موجبة');
    if (x <= 0) return 0;
    return (Math.pow(x, k / 2 - 1) * Math.exp(-x / 2)) / (Math.pow(2, k / 2) * gammaLanczos(k / 2));
  },
};

// ── Base-N / Programmer Mode ─────────────────────────────────────────────

export type NumberBase = 2 | 8 | 10 | 16;
export type BitWidth = 8 | 16 | 32;
export type BitwiseOp = 'AND' | 'OR' | 'XOR' | 'NAND' | 'NOR' | 'NOT' | 'SHL' | 'SHR';

export function clampToBitWidth(value: number, bits: BitWidth): number {
  const truncated = Math.trunc(value);
  if (bits === 32) return truncated | 0;
  const mask = (1 << bits) - 1;
  const unsigned = truncated & mask;
  const signBit = 1 << (bits - 1);
  return (unsigned & signBit) !== 0 ? unsigned - (1 << bits) : unsigned;
}

export function parseInBase(raw: string, base: NumberBase): number | null {
  const clean = raw.trim().replace(/[\s_]/g, '').toUpperCase();
  if (!clean) return null;
  const neg = clean.startsWith('-');
  const body = neg ? clean.slice(1) : clean;
  if (!body) return null;
  const pattern =
    base === 2 ? /^[01]+$/ : base === 8 ? /^[0-7]+$/ : base === 10 ? /^[0-9]+$/ : /^[0-9A-F]+$/;
  if (!pattern.test(body)) return null;
  const parsed = parseInt(body, base);
  if (!Number.isSafeInteger(parsed)) return null;
  return neg ? -parsed : parsed;
}

export function formatGroupedBinary(value: number, bits: BitWidth): string {
  const mask = bits === 32 ? 0xffffffff : (1 << bits) - 1;
  const unsigned = (Math.trunc(value) & mask) >>> 0;
  const bin = unsigned.toString(2).padStart(bits, '0');
  return bin.replace(/(.{4})/g, '$1 ').trim();
}

export function convertBase(
  value: number,
  bits: BitWidth = 32
): { dec: number; unsignedDec: number; hex: string; oct: string; bin: string; binGrouped: string } {
  const signed = clampToBitWidth(value, bits);
  const mask = bits === 32 ? 0xffffffff : (1 << bits) - 1;
  const unsigned = (signed & mask) >>> 0;
  return {
    dec: signed,
    unsignedDec: unsigned,
    hex: unsigned.toString(16).toUpperCase(),
    oct: unsigned.toString(8),
    bin: unsigned.toString(2),
    binGrouped: formatGroupedBinary(signed, bits),
  };
}

export function bitwiseCalc(op: BitwiseOp, a: number, b: number, bits: BitWidth = 32): number {
  const av = Math.trunc(a);
  const bv = Math.trunc(b);
  let res = 0;
  switch (op) {
    case 'AND':
      res = av & bv;
      break;
    case 'OR':
      res = av | bv;
      break;
    case 'XOR':
      res = av ^ bv;
      break;
    case 'NAND':
      res = ~(av & bv);
      break;
    case 'NOR':
      res = ~(av | bv);
      break;
    case 'NOT':
      res = ~av;
      break;
    case 'SHL':
      res = av << Math.max(0, Math.min(31, bv));
      break;
    case 'SHR':
      res = av >> Math.max(0, Math.min(31, bv));
      break;
  }
  return clampToBitWidth(res, bits);
}

// ── Polynomial & Linear System Solvers ───────────────────────────────────

export interface QuadraticSolution {
  discriminant: number;
  kind: 'two_real' | 'one_real' | 'complex' | 'linear';
  roots: [Complex] | [Complex, Complex];
  vertex?: { x: number; y: number };
  stepsAr: string[];
}

export function solveQuadraticComplex(a: number, b: number, c: number): QuadraticSolution {
  if (Math.abs(a) < 1e-12) {
    if (Math.abs(b) < 1e-12) throw new Error('المعادلة ليست خطية أو تربيعية صالحة');
    const r = -c / b;
    return {
      discriminant: 0,
      kind: 'linear',
      roots: [{ re: r, im: 0 }],
      stepsAr: [`a = 0 → معادلة خطية: ${b}x + (${c}) = 0`, `x = ${Number(r.toPrecision(8))}`],
    };
  }
  const disc = b * b - 4 * a * c;
  const vx = -b / (2 * a);
  const vy = a * vx * vx + b * vx + c;
  const baseSteps = [`Δ = b² − 4ac = (${b})² − 4(${a})(${c}) = ${Number(disc.toPrecision(8))}`];
  if (Math.abs(disc) < 1e-12) {
    const r = -b / (2 * a);
    return {
      discriminant: 0,
      kind: 'one_real',
      roots: [{ re: r, im: 0 }],
      vertex: { x: vx, y: vy },
      stepsAr: [...baseSteps, `Δ = 0 → جذر حقيقي مكرر: x = −b / 2a = ${Number(r.toPrecision(8))}`],
    };
  }
  if (disc > 0) {
    const sd = Math.sqrt(disc);
    const r1 = (-b + sd) / (2 * a);
    const r2 = (-b - sd) / (2 * a);
    return {
      discriminant: disc,
      kind: 'two_real',
      roots: [
        { re: r1, im: 0 },
        { re: r2, im: 0 },
      ],
      vertex: { x: vx, y: vy },
      stepsAr: [
        ...baseSteps,
        `√Δ = ${Number(sd.toPrecision(8))}`,
        `x₁ = (${-b} + ${Number(sd.toPrecision(6))}) / ${2 * a} = ${Number(r1.toPrecision(8))}`,
        `x₂ = (${-b} − ${Number(sd.toPrecision(6))}) / ${2 * a} = ${Number(r2.toPrecision(8))}`,
      ],
    };
  }
  const sd = Math.sqrt(-disc);
  const re = -b / (2 * a);
  const im = sd / (2 * Math.abs(a));
  return {
    discriminant: disc,
    kind: 'complex',
    roots: [
      { re, im },
      { re, im: -im },
    ],
    vertex: { x: vx, y: vy },
    stepsAr: [
      ...baseSteps,
      `Δ < 0 → جذران مركّبان مترافقان`,
      `x = ${complexOps.format({ re, im })} , ${complexOps.format({ re, im: -im })}`,
    ],
  };
}

export function solveCubic(a: number, b: number, c: number, d: number): Complex[] {
  if (Math.abs(a) < 1e-12) return solveQuadraticComplex(b, c, d).roots;
  const A = b / a;
  const B = c / a;
  const C = d / a;
  const p = B - (A * A) / 3;
  const q = (2 * A * A * A) / 27 - (A * B) / 3 + C;
  const disc = (q * q) / 4 + (p * p * p) / 27;
  const shift = -A / 3;

  if (disc > 1e-12) {
    const sd = Math.sqrt(disc);
    const u = Math.cbrt(-q / 2 + sd);
    const v = Math.cbrt(-q / 2 - sd);
    const r1 = u + v + shift;
    const re2 = -(u + v) / 2 + shift;
    const im2 = (Math.sqrt(3) * (u - v)) / 2;
    return [
      { re: r1, im: 0 },
      { re: re2, im: im2 },
      { re: re2, im: -im2 },
    ];
  }
  if (Math.abs(disc) <= 1e-12) {
    const u = Math.cbrt(-q / 2);
    return [
      { re: 2 * u + shift, im: 0 },
      { re: -u + shift, im: 0 },
      { re: -u + shift, im: 0 },
    ];
  }
  const rho = Math.sqrt((-p * p * p) / 27);
  const phi = Math.acos(Math.max(-1, Math.min(1, -q / (2 * rho))));
  const m = 2 * Math.cbrt(rho);
  return [
    { re: m * Math.cos(phi / 3) + shift, im: 0 },
    { re: m * Math.cos((phi + 2 * Math.PI) / 3) + shift, im: 0 },
    { re: m * Math.cos((phi + 4 * Math.PI) / 3) + shift, im: 0 },
  ];
}

export interface LinearSystemResult {
  status: 'unique' | 'infinite' | 'none';
  solution?: number[];
  rref: Matrix;
}

export function solveLinearSystem(coefficients: Matrix, constants: number[]): LinearSystemResult {
  const n = coefficients.length;
  if (n === 0 || constants.length !== n) throw new Error('أبعاد النظام الخطي غير متطابقة');
  const aug: Matrix = coefficients.map((row, i) => [...row, constants[i]]);
  const rref = matrixOps.rref(aug);

  let inconsistent = false;
  let pivotCount = 0;
  for (let i = 0; i < n; i++) {
    const allZeroCoeff = rref[i].slice(0, n).every((v) => Math.abs(v) < 1e-9);
    const rhs = rref[i][n];
    if (allZeroCoeff && Math.abs(rhs) > 1e-9) {
      inconsistent = true;
    } else if (!allZeroCoeff) {
      pivotCount++;
    }
  }
  if (inconsistent) return { status: 'none', rref };
  if (pivotCount < n) return { status: 'infinite', rref };
  return { status: 'unique', solution: rref.map((row) => row[n]), rref };
}

// ── Financial & Practical Calculators ────────────────────────────────────

export function compoundInterest(
  principal: number,
  annualRatePct: number,
  years: number,
  compoundsPerYear = 12,
  monthlyContribution = 0
): { finalAmount: number; totalContributed: number; totalInterest: number } {
  const r = annualRatePct / 100;
  const n = Math.max(1, compoundsPerYear);
  const t = Math.max(0, years);
  const growth = Math.pow(1 + r / n, n * t);
  let finalAmount = principal * growth;
  if (monthlyContribution !== 0) {
    const monthlyRate = Math.pow(1 + r / n, n / 12) - 1;
    const months = Math.round(t * 12);
    if (Math.abs(monthlyRate) < 1e-12) {
      finalAmount += monthlyContribution * months;
    } else {
      finalAmount += monthlyContribution * ((Math.pow(1 + monthlyRate, months) - 1) / monthlyRate);
    }
  }
  const totalContributed = principal + monthlyContribution * Math.round(t * 12);
  return {
    finalAmount,
    totalContributed,
    totalInterest: finalAmount - totalContributed,
  };
}

export function loanPayment(
  principal: number,
  annualRatePct: number,
  years: number,
  paymentsPerYear = 12
): { payment: number; totalPaid: number; totalInterest: number; totalPayments: number } {
  const totalPayments = Math.max(1, Math.round(years * paymentsPerYear));
  const r = annualRatePct / 100 / paymentsPerYear;
  const payment =
    Math.abs(r) < 1e-12
      ? principal / totalPayments
      : (principal * r * Math.pow(1 + r, totalPayments)) / (Math.pow(1 + r, totalPayments) - 1);
  const totalPaid = payment * totalPayments;
  return { payment, totalPaid, totalInterest: totalPaid - principal, totalPayments };
}

export function percentChange(oldVal: number, newVal: number): { diff: number; pct: number } {
  const diff = newVal - oldVal;
  const pct = oldVal === 0 ? 0 : (diff / Math.abs(oldVal)) * 100;
  return { diff, pct };
}

// ── Physical Constants (CONST) & SI Prefixes ─────────────────────────────

export interface PhysicalConstant {
  symbol: string;
  nameAr: string;
  nameEn: string;
  value: string;
  unit: string;
  category: string;
}

export const PHYSICAL_CONSTANTS: PhysicalConstant[] = [
  // عام وميكانيكا
  { symbol: 'c', nameAr: 'سرعة الضوء في الفراغ', nameEn: 'Speed of light', value: '299792458', unit: 'm/s', category: 'عام' },
  { symbol: 'G', nameAr: 'ثابت الجذب العام', nameEn: 'Gravitational constant', value: '6.67430e-11', unit: 'N·m²/kg²', category: 'ميكانيكا' },
  { symbol: 'g', nameAr: 'تسارع الجاذبية الأرضية', nameEn: 'Standard gravity', value: '9.80665', unit: 'm/s²', category: 'ميكانيكا' },
  { symbol: 'atm', nameAr: 'الضغط الجوي القياسي', nameEn: 'Standard atmosphere', value: '101325', unit: 'Pa', category: 'عام' },
  { symbol: 'vₛ', nameAr: 'سرعة الصوت في الهواء (20°C)', nameEn: 'Speed of sound (air)', value: '343', unit: 'm/s', category: 'ميكانيكا' },
  { symbol: 'ρw', nameAr: 'كثافة الماء القياسية', nameEn: 'Water density', value: '1000', unit: 'kg/m³', category: 'ميكانيكا' },
  // كمية وذرية
  { symbol: 'h', nameAr: 'ثابت بلانك', nameEn: 'Planck constant', value: '6.62607015e-34', unit: 'J·s', category: 'كمية' },
  { symbol: 'ħ', nameAr: 'ثابت بلانك المختزل', nameEn: 'Reduced Planck constant', value: '1.054571817e-34', unit: 'J·s', category: 'كمية' },
  { symbol: 'α', nameAr: 'ثابت البنية الدقيقة', nameEn: 'Fine-structure constant', value: '7.2973525693e-3', unit: '—', category: 'كمية' },
  { symbol: 'a₀', nameAr: 'نصف قطر بور', nameEn: 'Bohr radius', value: '5.29177210903e-11', unit: 'm', category: 'ذرية' },
  { symbol: 'R∞', nameAr: 'ثابت ريدبرغ', nameEn: 'Rydberg constant', value: '10973731.56816', unit: 'm⁻¹', category: 'ذرية' },
  { symbol: 'mₑ', nameAr: 'كتلة الإلكترون', nameEn: 'Electron mass', value: '9.1093837015e-31', unit: 'kg', category: 'ذرية' },
  { symbol: 'mₚ', nameAr: 'كتلة البروتون', nameEn: 'Proton mass', value: '1.67262192369e-27', unit: 'kg', category: 'ذرية' },
  { symbol: 'mₙ', nameAr: 'كتلة النيوترون', nameEn: 'Neutron mass', value: '1.67492749804e-27', unit: 'kg', category: 'ذرية' },
  { symbol: 'u', nameAr: 'وحدة الكتل الذرية', nameEn: 'Atomic mass unit', value: '1.66053906660e-27', unit: 'kg', category: 'ذرية' },
  { symbol: 'λC', nameAr: 'طول موجة كومبتون للإلكترون', nameEn: 'Compton wavelength', value: '2.42631023867e-12', unit: 'm', category: 'كمية' },
  { symbol: 'μB', nameAr: 'ماغنيتون بور', nameEn: 'Bohr magneton', value: '9.2740100783e-24', unit: 'J/T', category: 'كمية' },
  { symbol: 'lP', nameAr: 'طول بلانك', nameEn: 'Planck length', value: '1.616255e-35', unit: 'm', category: 'كمية' },
  { symbol: 'tP', nameAr: 'زمن بلانك', nameEn: 'Planck time', value: '5.391247e-44', unit: 's', category: 'كمية' },
  // كهرومغناطيسية
  { symbol: 'e', nameAr: 'الشحنة الأولية', nameEn: 'Elementary charge', value: '1.602176634e-19', unit: 'C', category: 'كهرومغناطيسية' },
  { symbol: 'ε₀', nameAr: 'سماحية الفراغ', nameEn: 'Vacuum permittivity', value: '8.8541878128e-12', unit: 'F/m', category: 'كهرومغناطيسية' },
  { symbol: 'μ₀', nameAr: 'نفاذية الفراغ', nameEn: 'Vacuum permeability', value: '1.25663706212e-6', unit: 'H/m', category: 'كهرومغناطيسية' },
  { symbol: 'kₑ', nameAr: 'ثابت كولوم', nameEn: 'Coulomb constant', value: '8.9875517923e9', unit: 'N·m²/C²', category: 'كهرومغناطيسية' },
  { symbol: 'Z₀', nameAr: 'ممانعة الفراغ المميزة', nameEn: 'Impedance of free space', value: '376.730313668', unit: 'Ω', category: 'كهرومغناطيسية' },
  { symbol: 'Φ₀', nameAr: 'كمّ الفيض المغناطيسي', nameEn: 'Magnetic flux quantum', value: '2.067833848e-15', unit: 'Wb', category: 'كهرومغناطيسية' },
  // حرارة وكيمياء
  { symbol: 'Nₐ', nameAr: 'عدد أفوجادرو', nameEn: 'Avogadro constant', value: '6.02214076e23', unit: 'mol⁻¹', category: 'كيمياء' },
  { symbol: 'R', nameAr: 'ثابت الغازات العام', nameEn: 'Gas constant', value: '8.314462618', unit: 'J/(mol·K)', category: 'كيمياء' },
  { symbol: 'kB', nameAr: 'ثابت بولتزمان', nameEn: 'Boltzmann constant', value: '1.380649e-23', unit: 'J/K', category: 'حرارة' },
  { symbol: 'σ', nameAr: 'ثابت ستيفان-بولتزمان', nameEn: 'Stefan-Boltzmann', value: '5.670374419e-8', unit: 'W/(m²·K⁴)', category: 'حرارة' },
  { symbol: 'b', nameAr: 'ثابت إزاحة فين', nameEn: 'Wien displacement constant', value: '2.897771955e-3', unit: 'm·K', category: 'حرارة' },
  { symbol: 'F', nameAr: 'ثابت فاراداي', nameEn: 'Faraday constant', value: '96485.33212', unit: 'C/mol', category: 'كيمياء' },
  { symbol: 'Vₘ', nameAr: 'الحجم المولي (STP)', nameEn: 'Molar volume (STP)', value: '22.41396954', unit: 'L/mol', category: 'كيمياء' },
  // فلك وكونيات
  { symbol: 'AU', nameAr: 'الوحدة الفلكية', nameEn: 'Astronomical unit', value: '1.495978707e11', unit: 'm', category: 'فلك' },
  { symbol: 'ly', nameAr: 'السنة الضوئية', nameEn: 'Light year', value: '9.46073047258e15', unit: 'm', category: 'فلك' },
  { symbol: 'pc', nameAr: 'الفرسخ الفلكي', nameEn: 'Parsec', value: '3.08567758149e16', unit: 'm', category: 'فلك' },
  { symbol: 'M☉', nameAr: 'كتلة الشمس', nameEn: 'Solar mass', value: '1.98847e30', unit: 'kg', category: 'فلك' },
];

export interface SiPrefix {
  symbol: string;
  nameAr: string;
  factor: string;
  insert: string;
}

export const SI_PREFIXES: SiPrefix[] = [
  { symbol: 'Q', nameAr: 'كويتا', factor: '10³⁰', insert: '*1e30' },
  { symbol: 'R', nameAr: 'رونا', factor: '10²⁷', insert: '*1e27' },
  { symbol: 'Y', nameAr: 'يوتا', factor: '10²⁴', insert: '*1e24' },
  { symbol: 'Z', nameAr: 'زيتا', factor: '10²¹', insert: '*1e21' },
  { symbol: 'E', nameAr: 'إكسا', factor: '10¹⁸', insert: '*1e18' },
  { symbol: 'P', nameAr: 'بيتا', factor: '10¹⁵', insert: '*1e15' },
  { symbol: 'T', nameAr: 'تيرا', factor: '10¹²', insert: '*1e12' },
  { symbol: 'G', nameAr: 'جيجا', factor: '10⁹', insert: '*1e9' },
  { symbol: 'M', nameAr: 'ميجا', factor: '10⁶', insert: '*1e6' },
  { symbol: 'k', nameAr: 'كيلو', factor: '10³', insert: '*1e3' },
  { symbol: 'h', nameAr: 'هكتو', factor: '10²', insert: '*1e2' },
  { symbol: 'da', nameAr: 'ديكا', factor: '10¹', insert: '*1e1' },
  { symbol: 'd', nameAr: 'ديسي', factor: '10⁻¹', insert: '*1e-1' },
  { symbol: 'c', nameAr: 'سنتي', factor: '10⁻²', insert: '*1e-2' },
  { symbol: 'm', nameAr: 'ملي', factor: '10⁻³', insert: '*1e-3' },
  { symbol: 'μ', nameAr: 'ميكرو', factor: '10⁻⁶', insert: '*1e-6' },
  { symbol: 'n', nameAr: 'نانو', factor: '10⁻⁹', insert: '*1e-9' },
  { symbol: 'p', nameAr: 'بيكو', factor: '10⁻¹²', insert: '*1e-12' },
  { symbol: 'f', nameAr: 'فيمتو', factor: '10⁻¹⁵', insert: '*1e-15' },
  { symbol: 'a', nameAr: 'أتو', factor: '10⁻¹⁸', insert: '*1e-18' },
  { symbol: 'z', nameAr: 'زيبتو', factor: '10⁻²¹', insert: '*1e-21' },
  { symbol: 'y', nameAr: 'يوكتو', factor: '10⁻²⁴', insert: '*1e-24' },
  { symbol: 'r', nameAr: 'رونتو', factor: '10⁻²⁷', insert: '*1e-27' },
  { symbol: 'q', nameAr: 'كويكتو', factor: '10⁻³⁰', insert: '*1e-30' },
];
