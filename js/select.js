// Daily selection: three problems, a deterministic function of the date and of
// your history at the moment the day is first opened. The picks are then frozen
// for that day so they do not change as you work through them.

import { getState, getDaily, setDaily } from './store.js';

export const DAILY_COUNT = 3;

function hash32(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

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

/**
 * How badly each template has gone so far. A miss counts 1, a hinted solve 0.5,
 * a clean solve pays back 0.25. Never below zero.
 */
export function missScores(items, attempts) {
  const tpl = new Map(items.map((it) => [it.id, it.template]));
  const score = {};
  for (const a of attempts) {
    const t = tpl.get(a.id);
    if (!t) continue;
    const d = a.result === 'missed' ? 1 : a.result === 'hinted' ? 0.5 : -0.25;
    score[t] = Math.max(0, (score[t] || 0) + d);
  }
  return score;
}

export function computeDaily(day, items, state) {
  const rand = mulberry32(hash32('daily:' + day));
  const scores = missScores(items, state.attempts);
  const attempted = new Set(state.attempts.map((a) => a.id));
  const queued = new Set(Object.keys(state.srs)); // these come back through review instead

  const base = (it) => {
    if (queued.has(it.id)) return 0;
    const miss = 1 + 2 * Math.min(scores[it.template] || 0, 3); // up to 7x for a template you keep missing
    return miss * (attempted.has(it.id) ? 0.15 : 1);            // prefer problems you have not seen
  };

  // Mix sources: when a book index exists, at least one original and one book problem.
  const hasBook = items.some((it) => it.kind === 'book' && base(it) > 0);
  const hasOrig = items.some((it) => it.kind === 'original' && base(it) > 0);
  const slots = hasBook && hasOrig ? ['original', 'book', 'any'] : ['any', 'any', 'any'];

  const picks = [];
  for (const slot of slots) {
    const cats = new Set(picks.map((p) => p.category));
    const tpls = new Set(picks.map((p) => p.template));
    const weight = (it) => {
      if (picks.includes(it)) return 0;
      if (slot !== 'any' && it.kind !== slot) return 0;
      let w = base(it);
      if (cats.has(it.category)) w *= 0.35; // spread categories within a day
      if (tpls.has(it.template)) w *= 0.1;  // and avoid the same template twice
      return w;
    };
    let pool = items.map((it) => [it, weight(it)]).filter(([, w]) => w > 0);
    if (!pool.length) {
      // Everything is queued for review or already picked: fall back to anything left.
      pool = items.filter((it) => !picks.includes(it)).map((it) => [it, 1]);
    }
    if (!pool.length) break;
    const total = pool.reduce((s, [, w]) => s + w, 0);
    let r = rand() * total;
    let chosen = pool[pool.length - 1][0];
    for (const [it, w] of pool) {
      r -= w;
      if (r < 0) {
        chosen = it;
        break;
      }
    }
    picks.push(chosen);
  }
  return picks.map((p) => p.id);
}

export function dailyPicks(day, items) {
  const byId = new Map(items.map((it) => [it.id, it]));
  const frozen = getDaily(day);
  if (frozen && frozen.length && frozen.every((id) => byId.has(id))) {
    return frozen.map((id) => byId.get(id));
  }
  const ids = computeDaily(day, items, getState());
  setDaily(day, ids);
  return ids.map((id) => byId.get(id));
}
