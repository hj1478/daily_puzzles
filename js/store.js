// Progress lives in localStorage under one key. Nothing leaves the browser
// unless you export it yourself from the Data page.

const KEY = 'daily-puzzles.v1';
export const REVIEW_DAYS = [7, 21]; // missed or hinted: back after 7 days, then 21

const blank = () => ({
  version: 1,
  attempts: [],                       // {id, at, day, result, hints, seconds, answer, note, gaveUp}
  srs: {},                            // id -> {stage: 1|2, due: 'YYYY-MM-DD'}
  daily: {},                          // day -> [id, id, id], frozen the first time the day is opened
  corrections: { entries: {}, offsets: {} }, // index fixes made in the UI
  external: {},                       // id -> {status, note, at} for puzzles on other sites
  drills: [],                         // mental-math sessions
  drillSettings: null,                // last length, level and question kinds chosen
});

function normalize(s) {
  const b = blank();
  if (!s || typeof s !== 'object') return b;
  return {
    version: 1,
    attempts: Array.isArray(s.attempts) ? s.attempts.filter((a) => a && a.id && a.day && a.result) : [],
    srs: s.srs && typeof s.srs === 'object' ? s.srs : {},
    daily: s.daily && typeof s.daily === 'object' ? s.daily : {},
    corrections: {
      entries: (s.corrections && s.corrections.entries) || {},
      offsets: (s.corrections && s.corrections.offsets) || {},
    },
    external: s.external && typeof s.external === 'object' ? s.external : {},
    drills: Array.isArray(s.drills) ? s.drills.filter((d) => d && d.at && Number.isFinite(d.asked)) : [],
    drillSettings: s.drillSettings && typeof s.drillSettings === 'object' ? s.drillSettings : null,
  };
}

function load() {
  try {
    return normalize(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return blank();
  }
}

let state = load();
let storageOk = true;

export const getState = () => state;
export const storageWorks = () => storageOk;

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    storageOk = true;
  } catch {
    storageOk = false; // private mode or quota: progress lasts for this tab only
  }
}

// ---- dates (local calendar days as 'YYYY-MM-DD') ---------------------------

const pad = (n) => String(n).padStart(2, '0');
export const fmtDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** ?date=YYYY-MM-DD overrides today, to preview another day's set. */
export function dateOverride() {
  const m = /[?&]date=(\d{4}-\d{2}-\d{2})\b/.exec(location.search);
  return m ? m[1] : null;
}

export const today = () => dateOverride() || fmtDay(new Date());

export function addDays(day, n) {
  const [y, m, d] = day.split('-').map(Number);
  return fmtDay(new Date(y, m - 1, d + n));
}

export function prettyDay(day) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  });
}

// ---- attempts and spaced repetition ----------------------------------------

export const attemptsFor = (id) => state.attempts.filter((a) => a.id === id);
export const lastAttempt = (id) => attemptsFor(id).at(-1) || null;

/**
 * Record one attempt and reschedule the problem.
 *   missed or hinted        -> due in 7 days (stage 1)
 *   solved while at stage 1 -> due in 21 days (stage 2)
 *   solved while at stage 2 -> retired from review
 *   solved, never missed    -> no review
 */
export function recordAttempt({ id, result, hints = 0, seconds = 0, answer = '', note = '', gaveUp = false }) {
  const day = today();
  state.attempts.push({ id, at: new Date().toISOString(), day, result, hints, seconds, answer, note, gaveUp });
  const cur = state.srs[id];
  if (result === 'solved') {
    if (cur && cur.stage === 1) state.srs[id] = { stage: 2, due: addDays(day, REVIEW_DAYS[1]) };
    else if (cur) delete state.srs[id];
  } else {
    state.srs[id] = { stage: 1, due: addDays(day, REVIEW_DAYS[0]) };
  }
  save();
  return state.srs[id] || null;
}

export function dueReviews(day = today()) {
  return Object.entries(state.srs)
    .filter(([, s]) => s.due <= day)
    .sort((a, b) => (a[1].due < b[1].due ? -1 : a[1].due > b[1].due ? 1 : a[0] < b[0] ? -1 : 1))
    .map(([id, s]) => ({ id, ...s }));
}

export function streaks() {
  const days = [...new Set(state.attempts.map((a) => a.day))].sort();
  if (!days.length) return { current: 0, longest: 0, activeDays: 0 };
  const set = new Set(days);
  let longest = 1;
  let run = 1;
  for (let i = 1; i < days.length; i++) {
    run = addDays(days[i - 1], 1) === days[i] ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  // The current streak survives until the end of today: yesterday still counts.
  let cursor = set.has(today()) ? today() : addDays(today(), -1);
  let current = 0;
  while (set.has(cursor)) {
    current++;
    cursor = addDays(cursor, -1);
  }
  return { current, longest, activeDays: days.length };
}

// ---- daily picks -----------------------------------------------------------

export function getDaily(day) {
  return state.daily[day] || null;
}

export function setDaily(day, ids) {
  state.daily[day] = ids;
  const keep = Object.keys(state.daily).sort().slice(-90);
  state.daily = Object.fromEntries(keep.map((d) => [d, state.daily[d]]));
  save();
}

// ---- index corrections -----------------------------------------------------

export const entryCorrection = (id) => state.corrections.entries[id] || {};

export function setEntryCorrection(id, patch) {
  const next = { ...entryCorrection(id), ...patch };
  for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
  if (Object.keys(next).length) state.corrections.entries[id] = next;
  else delete state.corrections.entries[id];
  save();
}

export function setOffsetCorrection(book, offset) {
  if (offset === undefined || offset === null) delete state.corrections.offsets[book];
  else state.corrections.offsets[book] = offset;
  save();
}

// ---- puzzles on other sites -------------------------------------------------

export const EXTERNAL_STATUS = { solved: 'Solved', tried: 'Tried, not solved', skipped: 'Skipped' };

export const externalRecord = (id) => state.external[id] || null;

export function setExternal(id, { status, note }) {
  if (!status && !note) delete state.external[id];
  else state.external[id] = { status: status || '', note: note || '', at: new Date().toISOString() };
  save();
}

// ---- mental-math sessions ----------------------------------------------------

export function addDrill(record) {
  state.drills = [...state.drills, record].slice(-500);
  save();
}

export function setDrillSettings(settings) {
  state.drillSettings = settings;
  save();
}

// ---- export / import -------------------------------------------------------

export function exportData() {
  return { app: 'daily-puzzles', exported: new Date().toISOString(), ...state };
}

export function importData(obj, mode) {
  if (!obj || obj.app !== 'daily-puzzles' || !Array.isArray(obj.attempts)) {
    throw new Error('This is not a Daily Puzzles export file.');
  }
  const inc = normalize(obj);
  if (mode === 'replace') {
    state = inc;
  } else {
    const key = (a) => `${a.id}|${a.at}`;
    const seen = new Set(state.attempts.map(key));
    const added = inc.attempts.filter((a) => !seen.has(key(a)));
    state.attempts = [...state.attempts, ...added].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
    // Review state: whichever side saw the problem most recently wins.
    const lastAt = (list, id) => list.filter((a) => a.id === id).map((a) => a.at).sort().at(-1) || '';
    for (const id of new Set([...Object.keys(state.srs), ...Object.keys(inc.srs)])) {
      if (lastAt(inc.attempts, id) > lastAt(state.attempts.filter((a) => !added.includes(a)), id)) {
        if (inc.srs[id]) state.srs[id] = inc.srs[id];
        else delete state.srs[id];
      }
    }
    state.daily = { ...inc.daily, ...state.daily };
    state.corrections.entries = { ...state.corrections.entries, ...inc.corrections.entries };
    state.corrections.offsets = { ...state.corrections.offsets, ...inc.corrections.offsets };
    const drillSeen = new Set(state.drills.map((d) => d.at));
    state.drills = [...state.drills, ...inc.drills.filter((d) => !drillSeen.has(d.at))]
      .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)).slice(-500);
    if (!state.drillSettings) state.drillSettings = inc.drillSettings;
    for (const [id, rec] of Object.entries(inc.external)) {
      if (!state.external[id] || (rec.at || '') > (state.external[id].at || '')) state.external[id] = rec;
    }
  }
  save();
  return { attempts: state.attempts.length };
}

export function resetAll() {
  state = blank();
  save();
}
