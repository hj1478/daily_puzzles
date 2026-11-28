// Loads the bundles written by tools/build.py and presents original problems
// and book index entries as one list of "items".

import { getState } from './store.js';

let problems = [];
let books = [];
let vocab = { categories: {}, templates: {} };
let external = [];

async function getJson(name) {
  const r = await fetch(`data/${name}.json`, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`data/${name}.json: HTTP ${r.status}. Run "python tools/build.py" first.`);
  return r.json();
}

export async function loadData() {
  [problems, books, vocab, external] = await Promise.all(
    [getJson('problems'), getJson('books'), getJson('templates'), getJson('external')]);
}

export const getBooks = () => books;
export const getExternal = () => external;
export const getBook = (id) => books.find((b) => b.book === id) || null;
export const categoryName = (id) => vocab.categories[id] || id;
export const templateName = (id) => vocab.templates[id] || id;
export const categoryIds = () => Object.keys(vocab.categories);
export const templateIds = () => Object.keys(vocab.templates);

/** PDF page = printed page + offset. A correction made in the UI wins over the index. */
export function bookOffset(bookId) {
  const c = getState().corrections.offsets[bookId];
  const b = getBook(bookId);
  return Number.isInteger(c) ? c : b ? b.page_offset : 0;
}

export function allItems() {
  const corr = getState().corrections.entries;
  const originals = problems.map((p) => ({ ...p, kind: 'original' }));
  const fromBooks = books.flatMap((b) =>
    b.entries.map((e) => {
      const c = corr[e.id] || {};
      return {
        id: e.id,
        kind: 'book',
        book: b.book,
        source: b.source,
        chapter: e.chapter,
        problem: e.problem,
        title: `${b.source}, problem ${e.problem}`,
        category: e.category,
        difficulty: e.difficulty,
        cue: e.cue,
        template: c.template ?? e.template,
        problemPage: c.problem_page ?? e.problem_page,
        solutionPage: c.solution_page !== undefined ? c.solution_page : e.solution_page,
        indexed: { template: e.template, problemPage: e.problem_page, solutionPage: e.solution_page },
        corrected: Object.keys(c).length > 0,
      };
    }));
  return [...originals, ...fromBooks];
}

export const getItem = (id) => allItems().find((it) => it.id === id) || null;

/** "Mosteller, problem 12, p. 34": enough to find the problem in the physical book. */
export function citation(item, which = 'problem') {
  if (item.kind !== 'book') return item.title;
  if (which === 'solution') {
    return item.solutionPage
      ? `${item.source}, solution to problem ${item.problem}, p. ${item.solutionPage}`
      : `${item.source}, problem ${item.problem}: no solution page in the index`;
  }
  return `${item.source}, problem ${item.problem}, p. ${item.problemPage}`;
}
