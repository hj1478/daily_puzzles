// Checks the mental-math generator: every generated answer is recomputed here
// with exact rational arithmetic (BigInt), independently of how js/mentalmath.js
// computed it. Run by CI.
//
//   node tests/mentalmath.test.mjs

import { TYPES, LEVELS, generate, isCorrect, dec, typeWeights } from '../js/mentalmath.js';

const PER_CELL = 4000; // questions per (type, level)

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- exact rationals -----------------------------------------------------------
const bgcd = (a, b) => (b ? bgcd(b, a % b) : a < 0n ? -a : a);
const norm = ([n, d]) => {
  const g = bgcd(n, d) || 1n;
  return d < 0n ? [-n / g, -d / g] : [n / g, d / g];
};
function rat(s) {
  if (s.includes('/')) {
    const [a, b] = s.split('/');
    return norm([BigInt(a), BigInt(b)]);
  }
  const [whole, frac = ''] = s.split('.');
  return norm([BigInt(whole + frac), 10n ** BigInt(frac.length)]);
}
const add = (a, b) => norm([a[0] * b[1] + b[0] * a[1], a[1] * b[1]]);
const sub = (a, b) => add(a, [-b[0], b[1]]);
const mul = (a, b) => norm([a[0] * b[0], a[1] * b[1]]);
const div = (a, b) => mul(a, [b[1], b[0]]);
const num = (a) => Number(a[0]) / Number(a[1]);
const HUNDRED = [100n, 1n];

function exactValue(check) {
  const a = check.args.map(rat);
  switch (check.kind) {
    case 'add': return add(a[0], a[1]);
    case 'sub': return sub(a[0], a[1]);
    case 'mul': return mul(a[0], a[1]);
    case 'div': return div(a[0], a[1]);
    case 'pctof': return div(mul(a[0], a[1]), HUNDRED);
    case 'whatpct': return mul(div(a[0], a[1]), HUNDRED);
    case 'pctchange': {
      const d = sub(a[1], a[0]);
      return mul(div(d[0] < 0n ? [-d[0], d[1]] : d, a[0]), HUNDRED);
    }
    case 'reversepct': return div(mul(a[0], HUNDRED), a[1]);
    default: return null;
  }
}

// ---- checks --------------------------------------------------------------------
let failures = 0;
let checked = 0;
const kinds = new Set();
function fail(q, why) {
  failures++;
  if (failures <= 15) console.log(`FAIL  ${why}\n      ${JSON.stringify(q)}`);
}
const close = (x, y, rel = 1e-9) => Math.abs(x - y) <= rel * Math.max(1, Math.abs(y));

function verify(q) {
  checked++;
  kinds.add(q.check.kind);
  if (!Number.isFinite(q.answer) || q.answer <= 0) return fail(q, 'answer is not a positive number');
  if (!TYPES[q.type]) return fail(q, 'unknown type');

  if (q.check.kind === 'sqrt') {
    const n = BigInt(q.check.args[0]);
    if (q.check.roundTo) {
      const a10 = BigInt(Math.round(q.answer * 10));        // answer = a10 / 10
      const lo = (2n * a10 - 1n) ** 2n;                     // (a10/10 - 0.05)^2 * 400
      const hi = (2n * a10 + 1n) ** 2n;                     // (a10/10 + 0.05)^2 * 400
      if (!(lo <= 400n * n && 400n * n <= hi)) return fail(q, 'square root is not rounded correctly');
    } else if (q.check.approx) {
      if (!close(q.answer * q.answer, Number(n), 1e-9)) return fail(q, 'square root is wrong');
    } else if (!Number.isInteger(q.answer) || BigInt(q.answer) ** 2n !== n) {
      return fail(q, 'not an exact square root');
    }
  } else {
    const exact = exactValue(q.check);
    if (!exact) return fail(q, `no rule for kind ${q.check.kind}`);
    const v = num(exact);
    if (q.check.roundTo) {
      if (Math.abs(q.answer - v) > q.check.roundTo / 2 + 1e-12) return fail(q, `not the rounded value of ${v}`);
    } else if (!close(q.answer, v)) {
      return fail(q, `answer ${q.answer} but exact value is ${v}`);
    }
    // Where the prompt promises a clean answer, it must be one.
    if (q.type === 'divide' && exact[1] !== 1n && exact[1] !== 10n && exact[1] !== 5n && exact[1] !== 2n) {
      return fail(q, 'division does not come out to one decimal place');
    }
    if (q.unit === 'percent' && exact[1] !== 1n) return fail(q, 'percentage is not a whole number');
  }

  // The operands the checker used must be the ones the prompt shows.
  const shown = q.text.replace(/\{,\}/g, '').replace(/\\dfrac\{(\d+)\}\{(\d+)\}/g, '$1/$2');
  for (const arg of q.check.args) {
    if (arg !== '1' && !shown.includes(arg)) return fail(q, `operand ${arg} is not in the prompt`);
  }
  if (/\\\(|\\\)/.test(q.text.replace(/\\\([^]*?\\\)/g, ''))) return fail(q, 'unbalanced math delimiters');

  // Grading.
  if (!isCorrect(q, q.display)) return fail(q, 'the displayed answer would be marked wrong');
  if (!isCorrect(q, String(q.answer))) return fail(q, 'the exact answer would be marked wrong');
  if (isCorrect(q, String(q.answer * 1.2 + 1))) return fail(q, 'an answer 20% off would be marked right');
  if (isCorrect(q, 'abc') || isCorrect(q, '')) return fail(q, 'a non-number would be marked right');
  if (q.unit === 'percent' && !isCorrect(q, `${q.answer}%`)) return fail(q, 'a reply with a % sign would be marked wrong');
  if (q.tolRel === 0 && q.tolAbs < 1e-6 && isCorrect(q, String(q.answer + 0.01))) {
    return fail(q, 'an exact question accepts a near miss');
  }
  return null;
}

if (dec(4760, 2) !== '47.6' || dec(5, 2) !== '0.05' || dec(1200, 2) !== '12' || dec(318, 1) !== '31.8' || dec(42, 0) !== '42') {
  failures++;
  console.log('FAIL  dec() formats decimals wrongly');
}

const perCell = {};
for (const type of Object.keys(TYPES)) {
  for (const level of Object.keys(LEVELS).map(Number)) {
    const rand = mulberry32(1000 * level + type.length * 7919 + type.charCodeAt(0));
    const texts = new Set();
    for (let i = 0; i < PER_CELL; i++) {
      const q = generate(rand, [type], level);
      if (q.type !== type) fail(q, `asked for ${type}`);
      verify(q);
      texts.add(q.text);
    }
    perCell[`${type}/${level}`] = texts.size;
    if (texts.size < 9) {
      failures++;
      console.log(`FAIL  ${type} level ${level}: only ${texts.size} distinct questions`);
    }
  }
}

const mixed = mulberry32(42);
const seenTypes = new Set();
for (let i = 0; i < 2000; i++) seenTypes.add(generate(mixed, Object.keys(TYPES), 2).type);
if (seenTypes.size !== Object.keys(TYPES).length) {
  failures++;
  console.log('FAIL  a mixed drill does not reach every type');
}

// ---- favouring weak kinds --------------------------------------------------------
function expect(cond, what) {
  if (!cond) {
    failures++;
    console.log(`FAIL  ${what}`);
  }
}
{
  const all = Object.keys(TYPES);
  const sum = (w) => Object.values(w).reduce((a, b) => a + b, 0);
  const none = typeWeights([], all, 2);
  expect(Math.abs(sum(none) - 1) < 1e-12, 'weights sum to 1');
  expect(all.every((t) => Math.abs(none[t] - 1 / all.length) < 1e-12), 'with no history every kind is equally likely');

  const history = [
    { level: 2, byType: { multiply: { asked: 40, correct: 40 }, fractions: { asked: 40, correct: 8 } } },
    { level: 3, byType: { multiply: { asked: 50, correct: 0 } } },  // another level: must be ignored
  ];
  const w = typeWeights(history, ['multiply', 'fractions', 'percent'], 2);
  expect(Math.abs(sum(w) - 1) < 1e-12, 'weights sum to 1 with history');
  expect(w.fractions > w.percent && w.percent > w.multiply, 'weak kind > untried kind > strong kind');
  expect(w.fractions / w.multiply > 2.5 && w.fractions / w.multiply < 4.01, 'weakest is favoured by between 2.5x and 4x');
  expect(Object.keys(typeWeights(history, ['multiply'], 2)).length === 1, 'unticked kinds get no weight');

  const rand = mulberry32(7);
  const counts = { multiply: 0, fractions: 0, percent: 0 };
  const N = 30000;
  for (let i = 0; i < N; i++) counts[generate(rand, Object.keys(counts), 2, w).type]++;
  expect(Object.keys(counts).every((t) => Math.abs(counts[t] / N - w[t]) < 0.01),
    `questions are drawn in proportion to the weights (${JSON.stringify(counts)})`);
  const only = generate(rand, ['multiply', 'fractions'], 2, { multiply: 0, fractions: 1 });
  expect(only.type === 'fractions', 'a kind with zero weight is not drawn');
}

console.log(`${checked} questions checked across ${Object.keys(perCell).length} type/level cells, ` +
  `${kinds.size} kinds of calculation, fewest distinct questions in a cell: ${Math.min(...Object.values(perCell))}`);
if (failures) {
  console.log(`${failures} failure(s)`);
  process.exit(1);
}
console.log('ok');
