// Puzzles that live on other sites. The repo holds a listing only (month, title,
// links); the puzzle itself opens on the publisher's site. What is stored here
// is your own status and note for each one.

import { h } from '../render.js';
import { getExternal } from '../data.js';
import { externalRecord, setExternal, EXTERNAL_STATUS } from '../store.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthLabel = (date) => `${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;

export function externalView(source) {
  const set = getExternal().find((x) => x.source === source);
  if (!set) {
    return { el: h('div.page', h('h1', source), h('p.muted', 'No listing is bundled for this source.')), title: source };
  }
  const entries = set.entries;
  const years = [...new Set(entries.map((e) => e.date.slice(0, 4)))];
  const f = { year: '', status: '' };
  const list = h('div', { 'data-list': 'external' });
  const summary = h('p.muted');

  const opt = (v, label) => h('option', { value: v }, label);
  const filter = (key, label, options) => h('label.filter', label,
    h('select', { 'data-filter': key, onchange: (e) => { f[key] = e.target.value; paint(); } }, opt('', 'All'), options));

  function row(e) {
    const rec = externalRecord(e.id) || { status: '', note: '' };
    const status = h('select', { 'aria-label': `Status of ${e.title}`, 'data-role': 'status' },
      opt('', 'Not started'), Object.entries(EXTERNAL_STATUS).map(([k, label]) => opt(k, label)));
    status.value = rec.status;
    const note = h('input', {
      type: 'text', maxlength: 300, placeholder: 'the trick was …, the cue was …',
      'aria-label': `Note on ${e.title}`, 'data-role': 'note',
    });
    note.value = rec.note;
    const saveRow = () => {
      setExternal(e.id, { status: status.value, note: note.value.trim() });
      li.dataset.status = status.value;
      paintSummary();
    };
    status.addEventListener('change', saveRow);
    note.addEventListener('change', saveRow);
    const li = h('li.ext', { 'data-id': e.id, 'data-status': rec.status },
      h('div.ext-head',
        h('span.ext-date', monthLabel(e.date)),
        h('a.ext-title', { href: e.puzzle_url, target: '_blank', rel: 'noopener noreferrer' }, e.title),
        e.solution_url
          ? h('a.small', { href: e.solution_url, target: '_blank', rel: 'noopener noreferrer' }, 'solution')
          : h('span.tag.quiet', 'current puzzle')),
      h('div.ext-mine', status, note));
    return li;
  }

  function paintSummary() {
    const recs = entries.map((e) => externalRecord(e.id)).filter(Boolean);
    const solved = recs.filter((r) => r.status === 'solved').length;
    const tried = recs.filter((r) => r.status === 'tried').length;
    summary.textContent = `${entries.length} puzzles, ${monthLabel(entries.at(-1).date)} to ${monthLabel(entries[0].date)}` +
      ` · ${solved} solved, ${tried} tried`;
  }

  function paint() {
    const shown = entries.filter((e) => {
      const st = (externalRecord(e.id) || {}).status || '';
      if (f.year && !e.date.startsWith(f.year)) return false;
      if (f.status === 'none' && st) return false;
      if (f.status && f.status !== 'none' && st !== f.status) return false;
      return true;
    });
    const groups = years.filter((y) => shown.some((e) => e.date.startsWith(y)));
    list.replaceChildren(...(groups.length
      ? groups.map((y) => h('section', h('h2', y), h('ul.ext-list', shown.filter((e) => e.date.startsWith(y)).map(row))))
      : [h('p.muted', 'Nothing matches these filters.')]));
    paintSummary();
  }

  const el = h('div.page',
    h('header.page-head', h('h1', set.title), summary,
      h('p.muted.small', 'Each puzzle opens on ', h('a', { href: set.home_url, target: '_blank', rel: 'noopener noreferrer' }, 'janestreet.com'),
        `. This page lists them and keeps your own status and notes, which are saved in this browser and included in your export. Listing refreshed ${set.fetched}.`)),
    h('div.filters',
      filter('year', 'Year', years.map((y) => opt(y, y))),
      filter('status', 'Status', [opt('none', 'Not started'), ...Object.entries(EXTERNAL_STATUS).map(([k, label]) => opt(k, label))])),
    list);
  paint();
  return { el, title: set.title };
}
