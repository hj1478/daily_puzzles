// Mental-math question generator. Pure functions, no DOM: the same module runs
// in the browser and in tests/mentalmath.test.mjs, which recomputes every
// answer with exact rational arithmetic.
//
// A question is
//   { type, text, answer, display, tolAbs, tolRel, unit, check }
// text     prompt, with \( \) math
// answer   the number a correct reply must match
// display  the answer as shown after a miss; also a string that itself counts as correct
// tolAbs / tolRel   how far a reply may be from `answer`
// unit     'percent' when the reply may carry a % sign
// check    { kind, args, ... } operands as plain strings, for the independent test

import { parseNumber } from './render.js';

export const TYPES = {
  addsub: 'Add and subtract',
  multiply: 'Multiply',
  divide: 'Divide',
  fractions: 'Fractions',
  percent: 'Percentages',
  powers: 'Squares and roots',
  estimate: 'Estimate',
};

export const LEVELS = { 1: 'Warm-up', 2: 'Standard', 3: 'Hard' };

const int = (r, a, b) => a + Math.floor(r() * (b - a + 1));
const pick = (r, xs) => xs[Math.floor(r() * xs.length)];
const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));

/** Integer n scaled by 10^-places, as an exact decimal string: dec(4760, 2) = "47.6". */
export function dec(n, places) {
  const neg = n < 0;
  const s = String(Math.abs(n)).padStart(places + 1, '0');
  let out = places ? `${s.slice(0, -places)}.${s.slice(-places)}` : s;
  if (places) out = out.replace(/\.?0+$/, '');
  return (neg ? '-' : '') + out;
}

/** Number string for TeX, with thin-space-free thousands separators: 12{,}345.6 */
const tex = (v) => {
  const [whole, frac] = String(v).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, '{,}');
  return frac ? `${grouped}.${frac}` : grouped;
};
const plain = (v) => {
  const [whole, frac] = String(v).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return frac ? `${grouped}.${frac}` : grouped;
};
const frac = (n, d) => `\\dfrac{${n}}{${d}}`;

function reduced(n, d) {
  const g = gcd(n, d);
  return [n / g, d / g];
}
const fracDisplay = (n, d) => {
  const [a, b] = reduced(n, d);
  return b === 1 ? String(a) : `${a}/${b}`;
};

const EXACT = 1e-9;

function q(type, text, answer, display, check, extra = {}) {
  return { type, text, answer, display, tolAbs: EXACT, tolRel: 0, unit: null, check, ...extra };
}

// ---- generators ---------------------------------------------------------------

function addsub(r, level) {
  const sub = r() < 0.5;
  let a;
  let b;
  let places = 0;
  if (level === 1) [a, b] = [int(r, 12, 99), int(r, 12, 99)];
  else if (level === 2) [a, b] = [int(r, 101, 999), int(r, 101, 999)];
  else if (r() < 0.5) [a, b] = [int(r, 1001, 9999), int(r, 1001, 9999)];
  else {
    places = 2;
    [a, b] = [int(r, 1001, 9999), int(r, 1001, 9999)]; // hundredths: 10.01 to 99.99
  }
  if (sub && a === b) b -= 1;
  if (sub && a < b) [a, b] = [b, a];
  const [sa, sb] = [dec(a, places), dec(b, places)];
  const res = dec(sub ? a - b : a + b, places);
  return q('addsub', `\\(${tex(sa)} ${sub ? '-' : '+'} ${tex(sb)}\\)`, Number(res), plain(res),
    { kind: sub ? 'sub' : 'add', args: [sa, sb] });
}

function multiply(r, level) {
  let sa;
  let sb;
  let res;
  if (level === 1) {
    const [a, b] = [int(r, 3, 9), int(r, 12, 99)];
    [sa, sb, res] = [String(a), String(b), String(a * b)];
  } else if (level === 2) {
    const [a, b] = [int(r, 11, 99), int(r, 11, 99)];
    [sa, sb, res] = [String(a), String(b), String(a * b)];
  } else if (r() < 0.5) {
    const [a, b] = [int(r, 11, 99), int(r, 101, 999)];
    [sa, sb, res] = [String(a), String(b), String(a * b)];
  } else {
    const places = int(r, 1, 2);
    let a = int(r, 11, 99);
    if (a % 10 === 0) a += 1; // keep it a genuine decimal
    const b = 10 * int(r, 2, 90);
    [sa, sb, res] = [dec(a, places), String(b), dec(a * b, places)];
  }
  return q('multiply', `\\(${tex(sa)} \\times ${tex(sb)}\\)`, Number(res), plain(res), { kind: 'mul', args: [sa, sb] });
}

function divide(r, level) {
  let n;
  let b;
  let res;
  if (level === 1) {
    b = int(r, 2, 9);
    const k = int(r, 11, 99);
    [n, res] = [b * k, String(k)];
  } else if (level === 2) {
    b = int(r, 11, 29);
    const k = int(r, 12, 99);
    [n, res] = [b * k, String(k)];
  } else {
    // quotient with one decimal place, dividend still a whole number
    let k10;
    do {
      b = int(r, 12, 48);
      k10 = int(r, 105, 995);
    } while (k10 % 10 === 0 || (b * k10) % 10 !== 0);
    [n, res] = [(b * k10) / 10, dec(k10, 1)];
  }
  return q('divide', `\\(${tex(n)} \\div ${b}\\)`, Number(res), plain(res), { kind: 'div', args: [String(n), String(b)] });
}

function properFraction(r, dens) {
  let n;
  let d;
  do {
    d = pick(r, dens);
    n = int(r, 1, d - 1);
  } while (gcd(n, d) !== 1);
  return [n, d];
}

const SMALL_DENS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

function fractions(r, level) {
  if (level === 1) {
    const [n, d] = properFraction(r, [2, 4, 5, 8, 10, 20, 25]);
    const res = String(n / d);
    return q('fractions', `Write \\(${frac(n, d)}\\) as a decimal.`, n / d, res, { kind: 'div', args: [String(n), String(d)] });
  }
  if (level === 3 && r() < 0.5) {
    const [n, d] = properFraction(r, [3, 6, 7, 9, 11, 12, 13, 16]);
    const res = Math.round((n / d) * 1000) / 1000;
    return q('fractions', `Write \\(${frac(n, d)}\\) as a decimal, to 3 places.`, res, res.toFixed(3),
      { kind: 'div', args: [String(n), String(d)], roundTo: 0.001 }, { tolAbs: 0.0006 });
  }
  let [n1, d1] = properFraction(r, SMALL_DENS);
  let [n2, d2] = properFraction(r, SMALL_DENS);
  let kind;
  let sym;
  let num;
  let den;
  if (level === 2) {
    kind = r() < 0.5 ? 'add' : 'sub';
    if (kind === 'sub') {
      while (n1 * d2 === n2 * d1) [n2, d2] = properFraction(r, SMALL_DENS);
      if (n1 * d2 < n2 * d1) [n1, d1, n2, d2] = [n2, d2, n1, d1];
    }
    sym = kind === 'add' ? '+' : '-';
    [num, den] = [kind === 'add' ? n1 * d2 + n2 * d1 : n1 * d2 - n2 * d1, d1 * d2];
  } else {
    kind = r() < 0.5 ? 'mul' : 'div';
    sym = kind === 'mul' ? '\\times' : '\\div';
    [num, den] = kind === 'mul' ? [n1 * n2, d1 * d2] : [n1 * d2, d1 * n2];
  }
  // A reply may be the exact fraction or a decimal good to three places.
  return q('fractions', `\\(${frac(n1, d1)} ${sym} ${frac(n2, d2)}\\)`, num / den, fracDisplay(num, den),
    { kind, args: [`${n1}/${d1}`, `${n2}/${d2}`] }, { tolAbs: 0.002 });
}

function percent(r, level) {
  if (level === 1 || (level === 2 && r() < 0.5)) {
    const p = level === 1 ? pick(r, [5, 10, 15, 20, 25, 30, 40, 50, 60, 75]) : int(r, 1, 99);
    const n = level === 1 ? 20 * int(r, 2, 50) : 10 * int(r, 2, 99);
    const res = dec(p * n, 2);
    return q('percent', `\\(${p}\\%\\) of \\(${tex(n)}\\)`, Number(res), plain(res), { kind: 'pctof', args: [String(p), String(n)] });
  }
  if (level === 2) {
    let a;
    let b;
    let p;
    do {
      b = pick(r, [20, 25, 40, 50, 80, 120, 150, 200, 250, 400, 500]);
      p = int(r, 1, 150);
      a = (b * p) / 100;
    } while (!Number.isInteger(a) || p === 100);
    return q('percent', `\\(${tex(a)}\\) is what percent of \\(${tex(b)}\\)?`, p, `${p}%`,
      { kind: 'whatpct', args: [String(a), String(b)] }, { unit: 'percent' });
  }
  if (r() < 0.5) {
    const a = 20 * int(r, 1, 40);
    const p = 5 * int(r, 1, 19);
    const up = r() < 0.5;
    const b = (a * (100 + (up ? p : -p))) / 100;
    return q('percent', `\\(${tex(a)}\\) ${up ? 'rises' : 'falls'} to \\(${tex(b)}\\). Percent ${up ? 'increase' : 'decrease'}?`,
      p, `${p}%`, { kind: 'pctchange', args: [String(a), String(b)] }, { unit: 'percent' });
  }
  const n = 20 * int(r, 2, 60);
  const p = pick(r, [15, 35, 45, 55, 65, 85, 115, 125, 135, 150, 175]);
  const x = (n * p) / 100;
  return q('percent', `\\(${tex(x)}\\) is \\(${p}\\%\\) of what number?`, n, plain(n), { kind: 'reversepct', args: [String(x), String(p)] });
}

function powers(r, level) {
  const roll = r();
  if (level === 3 && roll < 1 / 3) {
    const k = int(r, 2, 19);
    const res = dec(25 * (2 * k + 1) ** 2, 2); // (k + 0.5)^2 = (2k + 1)^2 / 4
    return q('powers', `\\(${k}.5^2\\)`, Number(res), plain(res), { kind: 'mul', args: [`${k}.5`, `${k}.5`] });
  }
  if (level === 3 && roll < 2 / 3) {
    let n;
    do n = int(r, 2, 200); while (Number.isInteger(Math.sqrt(n)));
    const res = Math.round(Math.sqrt(n) * 10) / 10;
    return q('powers', `\\(\\sqrt{${n}}\\), to 1 decimal place`, res, res.toFixed(1),
      { kind: 'sqrt', args: [String(n)], roundTo: 0.1 }, { tolAbs: 0.051 });
  }
  const [lo, hi] = level === 1 ? [11, 25] : level === 2 ? [26, 99] : [101, 130];
  if (level < 3 && roll < 0.5) {
    const m = level === 1 ? int(r, 4, 20) : int(r, 21, 99);
    return q('powers', `\\(\\sqrt{${tex(m * m)}}\\)`, m, String(m), { kind: 'sqrt', args: [String(m * m)] });
  }
  const n = int(r, lo, hi);
  return q('powers', `\\(${n}^2\\)`, n * n, plain(n * n), { kind: 'mul', args: [String(n), String(n)] });
}

function estimate(r, level) {
  const tolRel = level === 3 ? 0.03 : 0.05;
  const within = `within ${Math.round(tolRel * 100)}%`;
  const show = (v) => `≈ ${plain(Number(v.toPrecision(4)))}`;
  const roll = r();
  if (level === 1 || (level === 2 && roll < 0.5)) {
    const a = level === 1 ? int(r, 11, 99) : int(r, 101, 999);
    const b = int(r, 101, 999);
    return q('estimate', `Estimate \\(${a} \\times ${b}\\), ${within}.`, a * b, show(a * b),
      { kind: 'mul', args: [String(a), String(b)] }, { tolAbs: 0, tolRel });
  }
  if (level === 2) {
    const n = int(r, 1001, 9999);
    const b = int(r, 11, 99);
    return q('estimate', `Estimate \\(${tex(n)} \\div ${b}\\), ${within}.`, n / b, show(n / b),
      { kind: 'div', args: [String(n), String(b)] }, { tolAbs: 0, tolRel });
  }
  if (roll < 1 / 3) {
    const n = pick(r, [13, 14, 17, 19, 21, 23, 27, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97]);
    return q('estimate', `Estimate \\(${frac(1, n)}\\) as a decimal, ${within}.`, 1 / n, show(1 / n),
      { kind: 'div', args: ['1', String(n)] }, { tolAbs: 0, tolRel });
  }
  if (roll < 2 / 3) {
    const [a, b] = [int(r, 101, 999), int(r, 101, 999)];
    const [sa, sb] = [dec(a, 2), dec(b, 1)];
    return q('estimate', `Estimate \\(${sa} \\times ${sb}\\), ${within}.`, Number(dec(a * b, 3)), show((a * b) / 1000),
      { kind: 'mul', args: [sa, sb] }, { tolAbs: 0, tolRel });
  }
  const n = int(r, 1000, 99999);
  return q('estimate', `Estimate \\(\\sqrt{${tex(n)}}\\), ${within}.`, Math.sqrt(n), show(Math.sqrt(n)),
    { kind: 'sqrt', args: [String(n)], approx: true }, { tolAbs: 0, tolRel });
}

const GENERATORS = { addsub, multiply, divide, fractions, percent, powers, estimate };

/**
 * How often each kind should come up when favouring weak kinds, as weights that
 * sum to 1. Based on accuracy in past sessions at the same level:
 *   weight = 1 + 3 * (1 - accuracy),  accuracy = (correct + 1) / (asked + 2)
 * The +1/+2 keeps a kind with little history near the middle, so a kind you
 * have never tried counts as weak (accuracy 0.5) rather than perfect. The
 * weakest kind comes up at most about four times as often as the strongest.
 */
export function typeWeights(drills, types, level) {
  const list = types.filter((t) => GENERATORS[t]);
  const tally = Object.fromEntries(list.map((t) => [t, { asked: 0, correct: 0 }]));
  for (const d of drills) {
    if (d.level !== level) continue;
    for (const [t, v] of Object.entries(d.byType || {})) {
      if (!tally[t]) continue;
      tally[t].asked += v.asked;
      tally[t].correct += v.correct;
    }
  }
  const raw = list.map((t) => 1 + 3 * (1 - (tally[t].correct + 1) / (tally[t].asked + 2)));
  const total = raw.reduce((a, b) => a + b, 0);
  return Object.fromEntries(list.map((t, i) => [t, raw[i] / total]));
}

/**
 * One question of a random type from `types`, at level 1, 2 or 3. `rand` returns a
 * number in [0, 1). With `weights` (type -> weight) kinds are drawn in proportion
 * to their weight; without it every kind is equally likely.
 */
export function generate(rand, types, level, weights = null) {
  const all = types.filter((t) => GENERATORS[t]);
  const list = all.length ? all : Object.keys(GENERATORS);
  let type = list[list.length - 1];
  if (weights) {
    const total = list.reduce((s, t) => s + (weights[t] || 0), 0);
    let x = rand() * total;
    for (const t of list) {
      x -= weights[t] || 0;
      if (x < 0) {
        type = t;
        break;
      }
    }
    if (!(total > 0)) type = pick(rand, list);
  } else {
    type = pick(rand, list);
  }
  return GENERATORS[type](rand, level);
}

/** Does this typed reply count as correct? */
export function isCorrect(question, reply) {
  let s = String(reply).trim();
  if (question.unit === 'percent') s = s.replace(/%$/, '');
  const x = parseNumber(s);
  if (!Number.isFinite(x)) return false;
  const tol = Math.max(question.tolAbs, question.tolRel * Math.abs(question.answer));
  return Math.abs(x - question.answer) <= tol + 1e-12;
}
