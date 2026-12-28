import { evaluateExpression, safeEvaluatePreview } from '../calculator.ts';
import {
  PHYSICAL_CONSTANTS,
  SI_PREFIXES,
  bitwiseCalc,
  compoundInterest,
  computeStats,
  convertBase,
  distributions,
  linearRegression,
  loanPayment,
  matrixOps,
  parseInBase,
  percentChange,
  solveCubic,
  solveLinearSystem,
  solveQuadraticComplex,
} from '../calcAdvanced.ts';
import {
  ALL_CHAPTER_ENTRIES,
  ALL_GLOSSARY_TERMS,
  ALL_TIMELINE_EVENTS,
  CHAPTER_BY_ID,
  SCIENCE_VOLUMES,
  TOTAL_ENCYCLOPEDIA_CHAPTERS,
} from '../../components/calculator/scienceEncyclopediaData.ts';

let passed = 0;
function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(`FAIL [encyclopediaAndCalcV2]: ${msg}`);
  passed++;
}
function assertClose(actual: number, expected: number, tol: number, msg: string) {
  if (!Number.isFinite(actual) || Math.abs(actual - expected) > tol) {
    throw new Error(`FAIL [encyclopediaAndCalcV2]: ${msg} (got ${actual}, expected ${expected})`);
  }
  passed++;
}

// 1. Upgraded calculator.ts functions & constants
{
  const evalNum = (expr: string, angleUnit: 'DEG' | 'RAD' = 'DEG') => {
    const res = evaluateExpression(expr, { angleUnit });
    if (!res.ok) throw new Error(`FAIL [encyclopediaAndCalcV2]: Expected ok for "${expr}", got error: ${res.error}`);
    passed++;
    return res.value;
  };

  assertClose(evalNum('sin30'), 0.5, 1e-9, 'sin30 backward compat');
  assertClose(evalNum('log2(1024)'), 10, 1e-9, 'log2(1024)');
  assertClose(evalNum('exp2(8)'), 256, 1e-9, 'exp2(8)');
  assertClose(evalNum('rad2deg(pi)'), 180, 1e-9, 'rad2deg(pi)');
  assertClose(evalNum('deg2rad(180)'), Math.PI, 1e-9, 'deg2rad(180)');
  assertClose(evalNum('hypot(3, 4)'), 5, 1e-9, 'hypot(3,4)');
  assertClose(evalNum('clamp(15, 0, 10)'), 10, 1e-9, 'clamp upper');
  assertClose(evalNum('lerp(10, 20, 0.25)'), 12.5, 1e-9, 'lerp');
  assertClose(evalNum('fibo(10)'), 55, 1e-9, 'fibo(10)');
  assertClose(evalNum('isprime(97)'), 1, 1e-9, 'isprime(97)');
  assertClose(evalNum('isprime(91)'), 0, 1e-9, 'isprime(91)');
  assertClose(evalNum('gamma(5)'), 24, 1e-6, 'gamma(5)=4!');
  assertClose(evalNum('erf(0)'), 0, 1e-6, 'erf(0)=0');
  assertClose(evalNum('phi'), (1 + Math.sqrt(5)) / 2, 1e-9, 'golden ratio phi');
  assertClose(evalNum('tau'), 2 * Math.PI, 1e-9, 'tau=2pi');
  assertClose(evalNum('mean(2, 4, 6, 8)'), 5, 1e-9, 'mean');
  assertClose(evalNum('median(10, 2, 6)'), 6, 1e-9, 'median');
  assertClose(evalNum('stddev(2, 4, 4, 4, 5, 5, 7, 9)'), 2, 1e-6, 'stddev');

  const preview = safeEvaluatePreview('2 + 3 * 4', { angleUnit: 'DEG' });
  assert(preview !== null && preview.value === 14 && preview.formatted.includes('14'), 'safeEvaluatePreview returns live value');
  assert(safeEvaluatePreview('sin(', { angleUnit: 'DEG' }) === null, 'safeEvaluatePreview ignores incomplete');
}

// 2. Base-N & Bitwise
{
  assert(parseInBase('FF', 16) === 255, 'parse hex FF');
  assert(parseInBase('1010', 2) === 10, 'parse bin 1010');
  const conv8 = convertBase(255, 8);
  assert(conv8.dec === -1 && conv8.unsignedDec === 255 && conv8.hex === 'FF', 'convertBase 8-bit two complement');
  assert(bitwiseCalc('XOR', 0b1010, 0b1100, 8) === 0b0110, 'bitwise XOR');
  assert(bitwiseCalc('SHL', 3, 2, 8) === 12, 'bitwise SHL');
}

// 3. Solvers (Quadratic complex, Cubic, Linear Systems)
{
  const quad = solveQuadraticComplex(1, 0, 1);
  assert(quad.kind === 'complex' && quad.roots.length === 2, 'quadratic complex roots');
  assertClose(Math.abs(quad.roots[0].im), 1, 1e-9, 'sqrt(-1) = i');

  const cubic = solveCubic(1, -6, 11, -6); // (x-1)(x-2)(x-3)
  const sortedRe = cubic.map((r) => r.re).sort((a, b) => a - b);
  assertClose(sortedRe[0], 1, 1e-6, 'cubic root 1');
  assertClose(sortedRe[1], 2, 1e-6, 'cubic root 2');
  assertClose(sortedRe[2], 3, 1e-6, 'cubic root 3');

  const unique = solveLinearSystem(
    [
      [2, 1],
      [1, -1],
    ],
    [5, 1],
  );
  assert(unique.status === 'unique' && !!unique.solution, 'linear unique');
  assertClose(unique.solution![0], 2, 1e-9, 'x=2');
  assertClose(unique.solution![1], 1, 1e-9, 'y=1');

  const none = solveLinearSystem(
    [
      [1, 1],
      [2, 2],
    ],
    [3, 5],
  );
  assert(none.status === 'none', 'inconsistent system returns none');

  const inf = solveLinearSystem(
    [
      [1, 1],
      [2, 2],
    ],
    [3, 6],
  );
  assert(inf.status === 'infinite', 'dependent system returns infinite');
}

// 4. Advanced Matrix, Stats, Distributions & Finance
{
  const eig = matrixOps.eigen2x2([
    [2, 0],
    [0, 5],
  ]);
  assert(eig.length === 2 && eig[0].im === 0 && eig[1].im === 0, 'eigen2x2 diagonal real');
  const sortedEig = eig.map((c) => c.re).sort((a, b) => a - b);
  assertClose(sortedEig[0], 2, 1e-9, 'eigen 2');
  assertClose(sortedEig[1], 5, 1e-9, 'eigen 5');
  assert(
    matrixOps.rank([
      [1, 2, 3],
      [2, 4, 6],
      [0, 1, 1],
    ]) === 2,
    'matrix rank=2',
  );

  const st = computeStats([1, 2, 3, 4, 5, 6, 7]);
  assert(st !== null && st.q1 !== undefined && st.q3 !== undefined, 'stats quartiles present');
  assertClose(st!.q1!, 2.5, 1e-6, 'Q1');
  assertClose(st!.q3!, 5.5, 1e-6, 'Q3');

  const reg = linearRegression([
    { x: 1, y: 3 },
    { x: 2, y: 5 },
    { x: 3, y: 7 },
  ]);
  assert(reg !== null, 'linear regression valid');
  assertClose(reg!.slope, 2, 1e-9, 'slope=2');
  assertClose(reg!.intercept, 1, 1e-9, 'intercept=1');
  assertClose(reg!.r2, 1, 1e-9, 'r2=1');

  assertClose(distributions.normalInv(0.5), 0, 1e-5, 'normalInv(0.5)=0');
  assertClose(distributions.normalInv(0.975), 1.959964, 1e-4, 'normalInv(0.975)=1.96');

  const ci = compoundInterest(10000, 12, 1, 12, 0);
  assertClose(ci.finalAmount, 10000 * Math.pow(1.01, 12), 1e-4, 'compoundInterest');
  const lp = loanPayment(12000, 0, 1, 12);
  assertClose(lp.payment, 1000, 1e-6, 'zero-interest loanPayment');
  assertClose(percentChange(200, 250).pct, 25, 1e-9, 'percentChange');

  assert(PHYSICAL_CONSTANTS.length >= 30, `PHYSICAL_CONSTANTS count >= 30 (${PHYSICAL_CONSTANTS.length})`);
  assert(SI_PREFIXES.length === 24, `SI_PREFIXES has all 24 prefixes (${SI_PREFIXES.length})`);
}

// 5. Encyclopedia V2 integrity & calcToken validation across ALL 10 volumes
{
  assert(SCIENCE_VOLUMES.length === 10, `Expected 10 volumes, got ${SCIENCE_VOLUMES.length}`);
  assert(TOTAL_ENCYCLOPEDIA_CHAPTERS >= 40, `Expected >= 40 chapters, got ${TOTAL_ENCYCLOPEDIA_CHAPTERS}`);
  assert(ALL_GLOSSARY_TERMS.length >= 100, `Expected >= 100 glossary terms, got ${ALL_GLOSSARY_TERMS.length}`);
  assert(ALL_TIMELINE_EVENTS.length >= 10, `Expected >= 10 timeline events, got ${ALL_TIMELINE_EVENTS.length}`);

  const volIds = new Set<string>();
  const chIds = new Set<string>();

  for (const vol of SCIENCE_VOLUMES) {
    assert(!volIds.has(vol.id), `Duplicate volume id: ${vol.id}`);
    volIds.add(vol.id);
    assert(vol.chapters.length > 0, `Volume ${vol.id} has chapters`);
    for (const ch of vol.chapters) {
      assert(!chIds.has(ch.id), `Duplicate chapter id: ${ch.id}`);
      chIds.add(ch.id);
      assert(ch.sections.length > 0, `Chapter ${ch.id} has sections`);
      assert(ch.examples.length > 0, `Chapter ${ch.id} has examples`);
      assert(ch.terms.length > 0, `Chapter ${ch.id} has terms`);
      assert(ch.quiz.length > 0, `Chapter ${ch.id} has quiz`);
      for (const q of ch.quiz) {
        assert(
          q.correctIndex >= 0 && q.correctIndex < q.options.length,
          `Invalid quiz correctIndex in ${ch.id}: ${q.question}`,
        );
      }
      for (const eq of ch.equations) {
        if (eq.calcToken) {
          const res = evaluateExpression(eq.calcToken, { angleUnit: 'DEG' });
          assert(
            res.ok && Number.isFinite(res.value),
            `Invalid calcToken "${eq.calcToken}" in ${ch.id} (${eq.label}): ${res.ok ? res.value : res.error}`,
          );
        }
      }
    }
  }

  for (const { chapter } of ALL_CHAPTER_ENTRIES) {
    for (const rid of chapter.relatedIds) {
      assert(Boolean(CHAPTER_BY_ID[rid]), `Broken relatedId "${rid}" in chapter "${chapter.id}"`);
    }
  }
}

console.log(`encyclopediaAndCalcV2.test.ts: ${passed} assertions passed.`);
