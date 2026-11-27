// The solve flow:
//   statement (or book page) -> 20-minute timer (skippable) -> your answer
//   -> hints (original problems) -> answer, solution, template and cue
//   -> one-line note -> solved / solved with hints / missed.
// Template and cue stay hidden until you submit an answer or give up.

import { h, rich, difficultyDots, resultBadge, fmtClock, parseNumber, valueToNumber, RESULT_LABEL } from '../render.js';
import { getItem, allItems, categoryName, templateName, templateIds, citation, bookOffset } from '../data.js';
import { recordAttempt, attemptsFor, getState, today, prettyDay, setEntryCorrection, dueReviews, REVIEW_DAYS } from '../store.js';
import { dailyPicks } from '../select.js';
import { createPdfPane } from '../pdfpane.js';

const TIMER_SECONDS = 20 * 60;
const EXACT_BAND = 0.005; // an answer within 0.5% of the stated value counts as the same number

const sessionKey = (id) => `daily-puzzles.session.${id}`;

function loadSession(id) {
  try {
    const s = JSON.parse(sessionStorage.getItem(sessionKey(id)));
    if (s && s.day === today()) return s;
  } catch { /* fall through */ }
  return { day: today(), phase: 'work', elapsed: 0, timerOff: false, paused: false, hints: 0, answer: '', gaveUp: false };
}

function saveSession(id, s) {
  try {
    sessionStorage.setItem(sessionKey(id), JSON.stringify(s));
  } catch { /* not essential */ }
}

function clearSession(id) {
  try {
    sessionStorage.removeItem(sessionKey(id));
  } catch { /* not essential */ }
}

/** Compare a typed answer with the stated one. null when either is not a single number. */
export function checkAnswer(item, text) {
  if (item.kind !== 'original') return null;
  const v = valueToNumber(item.answer.value);
  const x = parseNumber(text);
  if (!Number.isFinite(v) || !Number.isFinite(x)) return null;
  const band = item.answer.accept ?? EXACT_BAND;
  const ok = v === 0 ? Math.abs(x) <= EXACT_BAND : Math.abs(x - v) <= band * Math.abs(v);
  return { ok, band, estimation: item.answer.accept !== undefined };
}

function nextUp(currentId) {
  const day = today();
  const items = allItems();
  const doneToday = new Set(getState().attempts.filter((a) => a.day === day).map((a) => a.id));
  const queue = [...dueReviews(day).map((r) => r.id), ...dailyPicks(day, items).map((it) => it.id)];
  return queue.find((id) => id !== currentId && !doneToday.has(id) && items.some((it) => it.id === id)) || null;
}

export function problemView(id) {
  let item = getItem(id);
  if (!item) {
    return { el: h('div', h('h1', 'Problem not found'), h('p', h('a', { href: '#/today' }, 'Back to today'))) };
  }
  const isBook = item.kind === 'book';
  const s = loadSession(id);
  const cleanups = [];

  // ---- header ---------------------------------------------------------------
  const srs = getState().srs[id];
  const titleEl = h('h1');
  const subEl = h('p.muted');
  const paintHeader = () => {
    titleEl.textContent = item.title;
    subEl.textContent = isBook
      ? `${item.chapter ? item.chapter + ' · ' : ''}printed p. ${item.problemPage}`
      : '';
    subEl.hidden = !isBook;
  };
  paintHeader();
  const header = h('header.solve-head',
    h('p.meta',
      h('a', { href: '#/today' }, '← Today'),
      h('span.tag', categoryName(item.category)),
      difficultyDots(item.difficulty),
      h('span.tag.quiet', isBook ? 'Book' : 'Original'),
      srs ? h('span.tag.review', `Review, stage ${srs.stage} of ${REVIEW_DAYS.length}`) : null,
    ),
    titleEl, subEl);

  // ---- statement / book page -------------------------------------------------
  let pane = null;
  let statement;
  if (isBook) {
    pane = createPdfPane({
      bookId: item.book,
      citationText: () => citation(item, s.phase === 'work' ? 'problem' : 'solution'),
      pages: { problem: item.problemPage, solution: item.solutionPage },
    });
    cleanups.push(() => pane.destroy());
    statement = h('section.statement',
      h('p.cite', { 'data-role': 'citation' }, citation(item)),
      h('p.muted', 'Work from the book page. With a linked PDF it appears alongside; otherwise use the physical book.'));
  } else {
    statement = h('section.statement', rich(item.statement));
  }

  // ---- timer ----------------------------------------------------------------
  const clock = h('span.clock', { role: 'timer', 'aria-live': 'off' });
  const pauseBtn = h('button.btn.small', { type: 'button', onclick: () => { s.paused = !s.paused; paintTimer(); saveSession(id, s); } });
  const skipBtn = h('button.btn.small', { type: 'button', 'data-action': 'skip-timer', onclick: () => { s.timerOff = true; paintTimer(); saveSession(id, s); } }, 'Skip timer');
  const timerNote = h('span.muted.small');
  const timerBox = h('section.timer', clock, pauseBtn, skipBtn, timerNote);

  function paintTimer() {
    const left = TIMER_SECONDS - s.elapsed;
    timerBox.hidden = s.phase !== 'work' || s.timerOff;
    clock.textContent = left >= 0 ? fmtClock(left) : `+${fmtClock(-left)}`;
    clock.classList.toggle('over', left < 0);
    pauseBtn.textContent = s.paused ? 'Resume' : 'Pause';
    timerNote.textContent = left < 0
      ? 'Time is up. Commit to an answer or give up.'
      : s.paused ? 'Paused.' : '';
  }

  let lastTick = Date.now();
  const interval = setInterval(() => {
    const now = Date.now();
    // Wall-clock time, so the timer keeps running while you work on paper with the tab in the
    // background (browsers slow background timers to as little as one tick a minute). The cap
    // stops a closed laptop from counting as an hour of work.
    const dt = Math.min((now - lastTick) / 1000, 90);
    lastTick = now;
    if (s.phase !== 'work' || s.paused) return;
    s.elapsed += dt;
    paintTimer();
    if (Math.floor(s.elapsed) % 5 === 0) saveSession(id, s);
  }, 1000);
  cleanups.push(() => clearInterval(interval));

  // ---- answer ---------------------------------------------------------------
  const answerInput = h('input', {
    type: 'text', id: 'answer', autocomplete: 'off', spellcheck: false, value: s.answer,
    placeholder: isBook ? 'Your answer' : 'Your answer, e.g. 7/12 or 0.583',
    oninput: () => { s.answer = answerInput.value; saveSession(id, s); },
  });
  const submitBtn = h('button.btn.primary', { type: 'submit', 'data-action': 'submit' }, 'Submit answer');
  const giveUpBtn = h('button.btn', { type: 'button', 'data-action': 'give-up', onclick: () => reveal(true) }, 'Give up');
  const answerForm = h('form.answer', { onsubmit: (e) => { e.preventDefault(); if (answerInput.value.trim()) reveal(false); else answerInput.focus(); } },
    h('label', { for: 'answer' }, 'Your answer'),
    h('div.row', answerInput, submitBtn, giveUpBtn));

  // ---- hints (original problems only) -----------------------------------------
  const hintList = h('ol.hints');
  const hintBtn = h('button.btn.small', { type: 'button', 'data-action': 'hint', onclick: () => { s.hints++; paintHints(); saveSession(id, s); } });
  const hintBox = isBook ? null : h('section.hintbox', hintList, hintBtn);

  function paintHints() {
    if (isBook) return;
    hintList.replaceChildren(...item.hints.slice(0, s.hints).map((t) => h('li', rich(t))));
    hintBtn.hidden = s.phase !== 'work' || s.hints >= item.hints.length;
    hintBtn.textContent = `Show hint ${s.hints + 1} of ${item.hints.length}`;
    hintBox.hidden = s.hints === 0 && s.phase !== 'work';
  }

  // ---- reveal ---------------------------------------------------------------
  const revealBox = h('section.reveal', { hidden: true });
  const reflectBox = h('section.reflect', { hidden: true });
  const doneBox = h('section.done', { hidden: true });

  function reveal(gaveUp) {
    s.phase = 'revealed';
    s.gaveUp = gaveUp;
    s.answer = answerInput.value.trim();
    saveSession(id, s);
    paint();
    revealBox.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  function paintReveal() {
    const check = s.gaveUp ? null : checkAnswer(item, s.answer);
    const parts = [h('h2', 'Answer and method')];

    if (s.gaveUp) parts.push(h('p.verdict', 'You gave up on this one.'));
    else {
      parts.push(h('p.verdict', 'Your answer: ', h('strong', s.answer || '(blank)'),
        check ? h(check.ok ? 'span.badge.r-solved' : 'span.badge.r-missed',
          check.ok
            ? (check.estimation ? `within ${Math.round(check.band * 100)}% of the true value` : 'matches the stated answer')
            : (check.estimation ? `more than ${Math.round(check.band * 100)}% off` : 'does not match the stated answer'))
          : null));
    }

    parts.push(h('dl.method',
      h('dt', 'Template'), h('dd', { 'data-role': 'template' }, templateName(item.template)),
      h('dt', 'Cue'), h('dd', { 'data-role': 'cue' }, rich(item.cue, 'prose tight'))));

    if (isBook) {
      parts.push(h('p.cite', citation(item, 'solution')));
      if (item.solutionPage) {
        parts.push(h('p.muted', 'With a linked PDF, the viewer has moved to the solution page.'));
      }
    } else {
      parts.push(h('h3', 'Answer'), rich(item.answer.text), h('h3', 'Solution'), rich(item.solution));
    }

    const past = attemptsFor(id);
    if (past.length && s.phase !== 'done') {
      parts.push(h('details.past', h('summary', `Earlier attempts (${past.length})`),
        h('ul', past.slice().reverse().map((a) => h('li', a.day, ' ', resultBadge(a.result), a.note ? ` ${a.note}` : '')))));
    }
    revealBox.replaceChildren(...parts);
  }

  // ---- reflect and mark -------------------------------------------------------
  const noteInput = h('input', {
    type: 'text', id: 'note', autocomplete: 'off', maxlength: 300,
    placeholder: 'the trick was …, the cue was …',
    oninput: () => { s.note = noteInput.value; paintMarks(); saveSession(id, s); },
  });
  noteInput.value = s.note || '';
  const markBtns = ['solved', 'hinted', 'missed'].map((r) =>
    h('button.btn.mark', { type: 'button', 'data-result': r, class: `m-${r}`, onclick: () => finish(r) }, RESULT_LABEL[r]));
  const noNote = h('label.small.muted', h('input', { type: 'checkbox', id: 'no-note', onchange: () => paintMarks() }), ' save without a note');

  function suggested() {
    if (s.gaveUp) return 'missed';
    const check = checkAnswer(item, s.answer);
    if (check && !check.ok) return 'missed';
    return s.hints > 0 ? 'hinted' : 'solved';
  }

  function paintMarks() {
    const allow = noteInput.value.trim().length > 0 || noNote.querySelector('input').checked;
    const sug = suggested();
    for (const b of markBtns) {
      b.disabled = !allow;
      b.classList.toggle('suggested', b.dataset.result === sug);
    }
  }

  reflectBox.append(
    h('h2', 'One line before you move on'),
    h('label', { for: 'note' }, 'What was the trick, and what should have told you?'),
    noteInput,
    h('div.row.marks', markBtns),
    noNote);

  function finish(result) {
    const next = recordAttempt({
      id, result, hints: s.hints, seconds: Math.round(s.elapsed), answer: s.answer,
      note: noteInput.value.trim(), gaveUp: s.gaveUp,
    });
    s.phase = 'done';
    s.result = result;
    s.nextDue = next ? next.due : null;
    clearSession(id);
    paint();
    doneBox.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function paintDone() {
    const nextId = nextUp(id);
    doneBox.replaceChildren(
      h('p', 'Saved: ', resultBadge(s.result), ' ',
        s.nextDue ? `It comes back for review on ${prettyDay(s.nextDue)}.` : 'No review scheduled.'),
      h('p.row',
        nextId ? h('a.btn.primary', { href: `#/problem/${encodeURIComponent(nextId)}`, 'data-action': 'next' }, 'Next problem') : null,
        h('a.btn', { href: '#/today' }, 'Back to today'),
        h('a.btn', { href: '#/stats' }, 'Stats')));
  }

  // ---- fix the index entry (book problems) ------------------------------------
  let fixBox = null;
  if (isBook) {
    const f = {
      problem: h('input', { type: 'number', min: 1, id: 'fix-problem-page' }),
      solution: h('input', { type: 'number', min: 1, id: 'fix-solution-page' }),
      template: h('select', { id: 'fix-template' }, templateIds().map((t) => h('option', { value: t }, templateName(t)))),
      msg: h('span.muted.small', { role: 'status' }),
    };
    const templateRow = h('div.field', h('label', { for: 'fix-template' }, 'Template'), f.template);
    const templateLocked = h('p.muted.small', 'The template tag can be edited after you answer or give up.');
    const usePage = (input) => h('button.btn.small', {
      type: 'button',
      onclick: () => { const n = pane.currentPrinted(); if (n !== null) input.value = n; else f.msg.textContent = 'Link the PDF first.'; },
    }, 'Use page shown');

    const fill = () => {
      f.problem.value = item.problemPage;
      f.solution.value = item.solutionPage ?? '';
      f.template.value = item.template;
    };
    fill();

    const saveFix = (e) => {
      e.preventDefault();
      const pp = parseInt(f.problem.value, 10);
      const sp = f.solution.value === '' ? null : parseInt(f.solution.value, 10);
      if (!Number.isInteger(pp) || pp < 1 || (sp !== null && (!Number.isInteger(sp) || sp < 1))) {
        f.msg.textContent = 'Pages must be positive whole numbers.';
        return;
      }
      const tpl = s.phase === 'work' ? item.template : f.template.value;
      // Store only what differs from the index, so the export stays a list of real corrections.
      setEntryCorrection(id, {
        problem_page: pp !== item.indexed.problemPage ? pp : undefined,
        solution_page: sp !== item.indexed.solutionPage ? sp : undefined,
        template: tpl !== item.indexed.template ? tpl : undefined,
      });
      item = getItem(id);
      pane.setPages({ problem: item.problemPage, solution: item.solutionPage });
      if (pane.isOpen()) pane.goPrinted(s.phase === 'work' || !item.solutionPage ? item.problemPage : item.solutionPage);
      paintHeader();
      statement.querySelector('[data-role=citation]').textContent = citation(item);
      if (s.phase !== 'work') paintReveal();
      f.msg.textContent = 'Saved in this browser. It is included in your export.';
    };

    const resetFix = () => {
      setEntryCorrection(id, { problem_page: undefined, solution_page: undefined, template: undefined });
      item = getItem(id);
      fill();
      pane.setPages({ problem: item.problemPage, solution: item.solutionPage });
      paintHeader();
      statement.querySelector('[data-role=citation]').textContent = citation(item);
      if (s.phase !== 'work') paintReveal();
      f.msg.textContent = 'Back to the values in the index.';
    };

    fixBox = h('details.fix',
      h('summary', 'Fix this index entry'),
      h('form', { onsubmit: saveFix },
        h('p.muted.small', `Pages are printed page numbers. This book's offset is ${bookOffset(item.book)} ` +
          '(PDF page = printed page + offset); change it on the Books page.'),
        h('div.field', h('label', { for: 'fix-problem-page' }, 'Problem page'), f.problem, usePage(f.problem)),
        h('div.field', h('label', { for: 'fix-solution-page' }, 'Solution page'), f.solution, usePage(f.solution)),
        templateRow, templateLocked,
        h('div.row',
          h('button.btn.small.primary', { type: 'submit', 'data-action': 'save-fix' }, 'Save correction'),
          h('button.btn.small', { type: 'button', onclick: resetFix }, 'Reset to index'),
          f.msg)));
    fixBox.paintLock = () => {
      templateRow.hidden = s.phase === 'work';
      templateLocked.hidden = s.phase !== 'work';
    };
  }

  // ---- assemble ---------------------------------------------------------------
  function paint() {
    const working = s.phase === 'work';
    paintTimer();
    answerForm.hidden = !working;
    paintHints();
    revealBox.hidden = working;
    reflectBox.hidden = s.phase !== 'revealed';
    doneBox.hidden = s.phase !== 'done';
    if (!working) paintReveal();
    if (s.phase === 'revealed') paintMarks();
    if (s.phase === 'done') paintDone();
    if (pane && !working) pane.showSolution();
    if (fixBox) fixBox.paintLock();
  }

  const main = h('div.solve-main', header, statement, timerBox, answerForm, hintBox, revealBox, reflectBox, doneBox, fixBox);
  const el = h(isBook ? 'article.solve.with-pdf' : 'article.solve', main, pane ? pane.el : null);
  paint();
  if (pane) pane.refresh(false);

  return { el, cleanup: () => cleanups.forEach((fn) => fn()), title: item.title };
}

