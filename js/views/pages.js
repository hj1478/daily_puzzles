// Today, Browse, Stats, Books, Resources and Data pages.

import { h, difficultyDots, resultBadge, RESULT_LABEL } from '../render.js';
import { allItems, getBooks, categoryName, templateName, categoryIds, citation, bookOffset } from '../data.js';
import {
  getState, today, prettyDay, dateOverride, dueReviews, streaks, lastAttempt, addDays,
  exportData, importData, resetAll, setOffsetCorrection, storageWorks, REVIEW_DAYS,
} from '../store.js';
import { dailyPicks, missScores } from '../select.js';
import { linkBook, unlinkBook, linkInfo, fsaSupported } from '../pdfpane.js';

const link = (it) => `#/problem/${encodeURIComponent(it.id)}`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function itemCard(it, extra) {
  const done = getState().attempts.filter((a) => a.id === it.id && a.day === today()).at(-1);
  return h('li', h('a.card', { href: link(it), 'data-id': it.id, class: done ? 'is-done' : '' },
    h('span.card-meta',
      h('span.tag', categoryName(it.category)),
      difficultyDots(it.difficulty),
      h('span.tag.quiet', it.kind === 'book' ? 'Book' : 'Original'),
      done ? resultBadge(done.result) : null),
    h('span.card-title', it.kind === 'book' ? citation(it) : it.title),
    extra ? h('span.muted.small', extra) : null));
}

// ---- Today -------------------------------------------------------------------

export function todayView() {
  const day = today();
  const items = allItems();
  const byId = new Map(items.map((it) => [it.id, it]));
  const picks = dailyPicks(day, items);
  const due = dueReviews(day).filter((r) => byId.has(r.id));
  const st = streaks();
  const doneToday = new Set(getState().attempts.filter((a) => a.day === day).map((a) => a.id));
  const donePicks = picks.filter((p) => doneToday.has(p.id)).length;

  const el = h('div.page',
    dateOverride() ? h('p.banner', `Previewing ${day}. `, h('a', { href: location.pathname + '#/today' }, 'Back to the real date')) : null,
    !storageWorks() ? h('p.banner.warn', 'This browser is not saving progress (storage is blocked). Export from the Data page before closing the tab.') : null,
    h('header.page-head',
      h('h1', prettyDay(day)),
      h('p.muted', `${donePicks} of ${picks.length} done today`,
        st.current ? ` · streak ${plural(st.current, 'day')}` : '')),
    due.length ? h('section',
      h('h2', `Due for review (${due.length})`),
      h('p.muted.small', `Problems you missed or needed hints on come back after ${REVIEW_DAYS[0]} days, then ${REVIEW_DAYS[1]}.`),
      h('ol.cards', { 'data-list': 'due' }, due.map((r) => {
        const last = lastAttempt(r.id);
        return itemCard(byId.get(r.id), last ? `${RESULT_LABEL[last.result]} on ${last.day} · review ${r.stage} of ${REVIEW_DAYS.length}` : null);
      }))) : null,
    h('section',
      h('h2', "Today's three"),
      picks.length
        ? h('ol.cards', { 'data-list': 'daily' }, picks.map((it) => itemCard(it)))
        : h('p.muted', 'No problems loaded.')),
    h('p.muted.small', 'The set is fixed by the date and by your record when the day starts: templates you have missed are more likely to appear.'));
  return { el, title: 'Today' };
}

// ---- Browse ------------------------------------------------------------------

export function browseView() {
  const items = allItems();
  const state = getState();
  const dueSet = new Set(dueReviews().map((r) => r.id));
  const f = { category: '', difficulty: '', source: '', status: '' };
  const opt = (v, label) => h('option', { value: v }, label);
  const sel = (key, label, options) => h('label.filter', label,
    h('select', { 'data-filter': key, onchange: (e) => { f[key] = e.target.value; paint(); } }, opt('', 'All'), options));

  const tbody = h('tbody');
  const count = h('p.muted.small');

  function paint() {
    const rows = items.filter((it) => {
      const last = lastAttempt(it.id);
      if (f.category && it.category !== f.category) return false;
      if (f.difficulty && String(it.difficulty) !== f.difficulty) return false;
      if (f.source && (it.kind === 'book' ? it.book : 'original') !== f.source) return false;
      if (f.status === 'new' && last) return false;
      if (f.status === 'due' && !dueSet.has(it.id)) return false;
      if (['solved', 'hinted', 'missed'].includes(f.status) && (!last || last.result !== f.status)) return false;
      return true;
    });
    count.textContent = `${rows.length} of ${plural(items.length, 'problem')}`;
    tbody.replaceChildren(...rows.map((it) => {
      const last = lastAttempt(it.id);
      return h('tr',
        h('td', h('a', { href: link(it) }, it.kind === 'book' ? citation(it) : it.title)),
        h('td', categoryName(it.category)),
        h('td', difficultyDots(it.difficulty)),
        h('td', it.kind === 'book' ? it.source : 'Original'),
        h('td', last ? resultBadge(last.result) : h('span.muted', 'New'), dueSet.has(it.id) ? h('span.tag.review', 'due') : null),
        // The template is the thing you are training to recognise: hidden until you have tried the problem.
        h('td', last ? templateName(it.template) : h('span.muted', 'hidden until attempted')));
    }));
  }

  const el = h('div.page',
    h('header.page-head', h('h1', 'Browse'), count),
    h('div.filters',
      sel('category', 'Category', categoryIds().map((c) => opt(c, categoryName(c)))),
      sel('difficulty', 'Difficulty', [1, 2, 3].map((d) => opt(String(d), String(d)))),
      sel('source', 'Source', [opt('original', 'Original'), ...getBooks().map((b) => opt(b.book, b.source))]),
      sel('status', 'Status', [opt('new', 'Not attempted'), opt('solved', 'Solved'), opt('hinted', 'Solved with hints'), opt('missed', 'Missed'), opt('due', 'Due for review')])),
    h('div.table-wrap', h('table',
      h('thead', h('tr', ['Problem', 'Category', 'Difficulty', 'Source', 'Last result', 'Template'].map((t) => h('th', t)))),
      tbody)));
  paint();
  void state;
  return { el, title: 'Browse' };
}

// ---- Stats -------------------------------------------------------------------

function tally(attempts) {
  const t = { n: attempts.length, solved: 0, hinted: 0, missed: 0 };
  for (const a of attempts) t[a.result]++;
  t.accuracy = t.n ? t.solved / t.n : 0;
  return t;
}

const pct = (x) => `${Math.round(x * 100)}%`;

/** Thin segmented bar: one whole (the attempts) split into solved / hinted / missed. */
function splitBar(t) {
  const parts = ['solved', 'hinted', 'missed'].filter((k) => t[k] > 0);
  const label = ['solved', 'hinted', 'missed'].map((k) => `${RESULT_LABEL[k]}: ${t[k]} (${pct(t[k] / t.n)})`).join(', ');
  return h('div.splitbar', { role: 'img', 'aria-label': label, title: label },
    parts.map((k) => h(`span.seg.s-${k}`, { style: `flex-grow:${t[k]}` })));
}

function statTable(caption, rows) {
  return h('div.table-wrap', h('table.stats',
    h('caption', caption),
    h('thead', h('tr',
      h('th', ''), h('th.num', 'Attempts'), h('th.num', 'Solved'), h('th.num', 'With hints'), h('th.num', 'Missed'),
      h('th.num', 'Accuracy'), h('th', { 'aria-hidden': 'true' }, 'Split'))),
    h('tbody', rows.map(([name, t]) => h('tr',
      h('th', { scope: 'row' }, name),
      h('td.num', t.n), h('td.num', t.solved), h('td.num', t.hinted), h('td.num', t.missed),
      h('td.num', pct(t.accuracy)),
      h('td.barcell', splitBar(t)))))));
}

export function statsView() {
  const items = allItems();
  const byId = new Map(items.map((it) => [it.id, it]));
  const attempts = getState().attempts.filter((a) => byId.has(a.id));
  const st = streaks();
  const all = tally(attempts);

  const group = (keyOf) => {
    const m = new Map();
    for (const a of attempts) {
      const k = keyOf(byId.get(a.id));
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(a);
    }
    return m;
  };
  const byCat = group((it) => it.category);
  const byTpl = group((it) => it.template);
  const scores = missScores(items, attempts);

  const tile = (value, label) => h('div.tile', h('div.tile-value', value), h('div.tile-label', label));

  // Cue notes, newest first, filterable by template.
  const notes = attempts.filter((a) => a.note).slice().reverse();
  const noteList = h('ul.notes');
  const noteFilter = h('select', { id: 'note-filter', onchange: () => paintNotes() },
    h('option', { value: '' }, 'All templates'),
    [...new Set(notes.map((a) => byId.get(a.id).template))].sort().map((t) => h('option', { value: t }, templateName(t))));
  function paintNotes() {
    const t = noteFilter.value;
    const rows = notes.filter((a) => !t || byId.get(a.id).template === t);
    noteList.replaceChildren(...rows.map((a) => {
      const it = byId.get(a.id);
      return h('li',
        h('div.note-text', a.note),
        h('div.muted.small', a.day, ' · ', h('a', { href: link(it) }, it.title), ' · ', templateName(it.template), ' ', resultBadge(a.result)));
    }));
  }
  paintNotes();

  const el = h('div.page',
    h('header.page-head', h('h1', 'Stats')),
    h('div.tiles',
      tile(String(st.current), `current streak (${st.current === 1 ? 'day' : 'days'})`),
      tile(String(st.longest), 'longest streak'),
      tile(String(all.n), 'attempts'),
      tile(all.n ? pct(all.accuracy) : '–', 'solved without hints'),
      tile(String(dueReviews().length), 'due for review')),
    !all.n ? h('p.muted', 'Nothing yet. Solve a problem and your record shows up here.') : [
      h('p.legend', { 'aria-hidden': 'true' },
        h('span.key.s-solved'), 'Solved', h('span.key.s-hinted'), 'Solved with hints', h('span.key.s-missed'), 'Missed'),
      statTable('By category', categoryIds().filter((c) => byCat.has(c)).map((c) => [categoryName(c), tally(byCat.get(c))])),
      statTable('By template (most missed first)',
        [...byTpl.entries()]
          .map(([t, list]) => [t, tally(list)])
          .sort((a, b) => (scores[b[0]] || 0) - (scores[a[0]] || 0) || a[1].accuracy - b[1].accuracy || b[1].n - a[1].n)
          .map(([t, tl]) => [templateName(t), tl])),
      h('section',
        h('h2', 'Your cue notes'),
        notes.length
          ? [h('label.filter', { for: 'note-filter' }, 'Template ', noteFilter), noteList]
          : h('p.muted', 'No notes yet.')),
    ]);
  return { el, title: 'Stats' };
}

// ---- Books -------------------------------------------------------------------

export function booksView() {
  const books = getBooks();
  const items = allItems();
  const el = h('div.page', h('header.page-head', h('h1', 'Books'),
    h('p.muted', 'The site stores only an index of each book: where every problem is and what kind it is. ' +
      'To see a page, link your own copy of the PDF. It is opened by your browser and never uploaded.')));

  if (!books.length) {
    el.append(h('div.empty',
      h('p', 'No book is indexed yet.'),
      h('p.muted', 'Put your PDFs in /private/books (git-ignored) and build an index with the tools in /tools. The README has the steps.')));
    return { el, title: 'Books' };
  }

  for (const b of books) {
    const linkLine = h('p');
    const offsetInput = h('input', { type: 'number', id: `offset-${b.book}`, value: String(bookOffset(b.book)), class: 'narrow' });
    const offsetMsg = h('span.muted.small', { role: 'status' });

    const paintLink = async () => {
      const info = await linkInfo(b.book);
      linkLine.replaceChildren(...(info
        ? [h('span.badge.r-solved', 'PDF linked'), ` ${info.name} `,
           h('span.muted.small', info.kind === 'handle' ? '(file on your disk, opened on demand) ' : "(a copy kept in this browser's storage) "),
           h('button.btn.small', { type: 'button', 'data-action': 'relink', onclick: async () => { if (await linkBook(b.book)) paintLink(); } }, 'Choose another file'),
           ' ',
           h('button.btn.small', { type: 'button', 'data-action': 'unlink', onclick: async () => { await unlinkBook(b.book); paintLink(); } }, 'Unlink')]
        : [h('span.badge', 'No PDF linked'), ' ',
           h('button.btn.small.primary', { type: 'button', 'data-action': 'link-pdf', onclick: async () => { if (await linkBook(b.book)) paintLink(); } }, 'Link PDF…'),
           h('span.muted.small', fsaSupported()
             ? ' You pick the file once; the browser remembers it.'
             : ' This browser cannot remember a file on disk, so a copy is kept in its local storage instead.')]));
    };
    paintLink();

    const saveOffset = (e) => {
      e.preventDefault();
      const n = parseInt(offsetInput.value, 10);
      if (!Number.isInteger(n)) {
        offsetMsg.textContent = 'Enter a whole number.';
        return;
      }
      setOffsetCorrection(b.book, n === b.page_offset ? null : n);
      offsetMsg.textContent = n === b.page_offset ? 'Same as the index.' : `Saved. The index says ${b.page_offset}.`;
    };

    const entries = items.filter((it) => it.kind === 'book' && it.book === b.book);
    el.append(h('section.book', { 'data-book': b.book },
      h('h2', b.title), h('p.muted', `${b.author} · ${plural(entries.length, 'indexed problem')}`),
      linkLine,
      h('form.field', { onsubmit: saveOffset },
        h('label', { for: `offset-${b.book}` }, 'Page offset'), offsetInput,
        h('button.btn.small', { type: 'submit' }, 'Save'),
        h('span.muted.small', 'PDF page = printed page + offset. '), offsetMsg),
      h('details', h('summary', 'Index entries'),
        h('div.table-wrap', h('table',
          h('thead', h('tr', ['Problem', 'Chapter', 'Page', 'Solution', 'Category', 'Difficulty', 'Last result', 'Template'].map((t) => h('th', t)))),
          h('tbody', entries.map((it) => {
            const last = lastAttempt(it.id);
            return h('tr',
              h('td', h('a', { href: link(it) }, it.problem), it.corrected ? h('span.tag.quiet', { title: 'You corrected this entry' }, 'edited') : null),
              h('td', it.chapter), h('td.num', it.problemPage), h('td.num', it.solutionPage ?? '–'),
              h('td', categoryName(it.category)), h('td', difficultyDots(it.difficulty)),
              h('td', last ? resultBadge(last.result) : h('span.muted', 'New')),
              h('td', last ? templateName(it.template) : h('span.muted', 'hidden until attempted')));
          })))),
        h('p.muted.small', 'To fix a page or a template tag, open the problem and use "Fix this index entry".'))));
  }
  return { el, title: 'Books' };
}

// ---- Resources ---------------------------------------------------------------

const RESOURCES = [
  ['Jane Street puzzle archive', 'https://www.janestreet.com/puzzles/archive/',
    'A monthly puzzle going back to 2014, with solutions. Long, open-ended and often computational.'],
  ['Project Euler', 'https://projecteuler.net/archives',
    'Hundreds of problems where the mathematics makes the computation feasible. Good for number theory and counting.'],
  ['IBM Ponder This', 'https://research.ibm.com/haifa/ponderthis/index.shtml',
    'A monthly challenge from IBM Research that has run since 1998, with an archive of past problems and solutions.'],
  ['The Fiddler', 'https://thefiddler.substack.com/',
    "Zach Wissner-Gross's weekly puzzle column, the successor to The Riddler. Probability and geometry in short form."],
];

export function resourcesView() {
  const el = h('div.page',
    h('header.page-head', h('h1', 'Resources'), h('p.muted', 'More problems, once three a day is not enough.')),
    h('ul.resources', RESOURCES.map(([name, url, blurb]) =>
      h('li', h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, name), h('p.muted', blurb)))));
  return { el, title: 'Resources' };
}

// ---- Data --------------------------------------------------------------------

export function dataView() {
  const msg = h('p', { role: 'status', class: 'status-line' });
  const s = getState();
  const nCorr = Object.keys(s.corrections.entries).length + Object.keys(s.corrections.offsets).length;

  const doExport = () => {
    const blob = new Blob([JSON.stringify(exportData(), null, 2)], { type: 'application/json' });
    const a = h('a', { href: URL.createObjectURL(blob), download: `daily-puzzles-${today()}.json` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    msg.textContent = 'Export downloaded.';
  };

  const fileInput = h('input', { type: 'file', accept: 'application/json,.json', id: 'import-file' });
  const doImport = async (mode) => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) {
      msg.textContent = 'Choose an export file first.';
      return;
    }
    if (mode === 'replace' && !confirm('Replace everything in this browser with the contents of the file?')) return;
    try {
      const res = importData(JSON.parse(await file.text()), mode);
      msg.textContent = `Imported. ${plural(res.attempts, 'attempt')} on record.`;
    } catch (e) {
      msg.textContent = `Import failed: ${e.message}`;
    }
  };

  const el = h('div.page',
    h('header.page-head', h('h1', 'Data'),
      h('p.muted', "Your progress is stored in this browser's localStorage and nowhere else. Export it to back it up or move it to another browser.")),
    h('p', `${plural(s.attempts.length, 'attempt')}, ${plural(Object.keys(s.srs).length, 'problem')} in review, ${plural(nCorr, 'index correction')}, ${plural(Object.keys(s.external).length, 'Jane Street record')}, ${plural(s.drills.length, 'mental-math session')}.`),
    h('section', h('h2', 'Export'),
      h('p.muted', 'One JSON file with your attempts, notes, review schedule and index corrections.'),
      h('button.btn.primary', { type: 'button', 'data-action': 'export', onclick: doExport }, 'Download export')),
    h('section', h('h2', 'Import'),
      h('p', fileInput),
      h('div.row',
        h('button.btn', { type: 'button', 'data-action': 'import-merge', onclick: () => doImport('merge') }, 'Merge into this browser'),
        h('button.btn', { type: 'button', 'data-action': 'import-replace', onclick: () => doImport('replace') }, 'Replace this browser'))),
    h('section', h('h2', 'Reset'),
      h('button.btn.danger', { type: 'button', onclick: () => { if (confirm('Delete all progress in this browser? This cannot be undone.')) { resetAll(); msg.textContent = 'All progress deleted.'; } } }, 'Delete all progress')),
    msg,
    h('p.muted.small', `Review schedule: missed or hinted problems return after ${REVIEW_DAYS[0]} days; solve that review cleanly and they return once more after ${REVIEW_DAYS[1]}. `,
      `Tomorrow is ${addDays(today(), 1)}.`));
  return { el, title: 'Data' };
}
