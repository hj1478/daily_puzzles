// Mental-math drill: a fixed time, as many generated questions as you can
// answer. Type the answer and press Enter; a miss shows the right answer and
// moves on. Sessions are saved in localStorage and included in the export.

import { h, rich, fmtClock } from '../render.js';
import { TYPES, LEVELS, generate, isCorrect, typeWeights } from '../mentalmath.js';
import { getState, addDrill, setDrillSettings, today } from '../store.js';

const DURATIONS = [60, 120, 300];
const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '–');
const perMinute = (d) => (d.elapsed > 0 ? (d.correct / (d.elapsed / 60)).toFixed(1) : '–');

function defaults() {
  const s = getState().drillSettings || {};
  return {
    seconds: DURATIONS.includes(s.seconds) ? s.seconds : 120,
    level: [1, 2, 3].includes(s.level) ? s.level : 2,
    types: Array.isArray(s.types) && s.types.some((t) => TYPES[t]) ? s.types.filter((t) => TYPES[t]) : Object.keys(TYPES),
    favourWeak: s.favourWeak === true,
  };
}

export function mentalMathView() {
  const root = h('div.page.mm');
  let timer = null;
  const stop = () => {
    if (timer) clearInterval(timer);
    timer = null;
  };

  // ---- setup and history -------------------------------------------------------
  function showSetup() {
    stop();
    const cfg = defaults();
    const duration = h('select', { id: 'mm-duration' },
      DURATIONS.map((s) => h('option', { value: String(s) }, `${s / 60} minute${s === 60 ? '' : 's'}`)));
    duration.value = String(cfg.seconds);
    const level = h('select', { id: 'mm-level' }, Object.entries(LEVELS).map(([k, v]) => h('option', { value: k }, `${k}. ${v}`)));
    level.value = String(cfg.level);
    const boxes = Object.entries(TYPES).map(([k, label]) => {
      const box = h('input', { type: 'checkbox', value: k });
      box.checked = cfg.types.includes(k);
      return h('label.check', box, ` ${label}`);
    });
    const msg = h('span.muted.small', { role: 'status' });
    const favour = h('input', { type: 'checkbox', id: 'mm-favour' });
    favour.checked = cfg.favourWeak;
    const mix = h('p.muted.small', { 'data-role': 'mm-mix' });
    const chosen = () => boxes.map((b) => b.querySelector('input')).filter((b) => b.checked).map((b) => b.value);

    // Show what the setting will actually do before the drill starts.
    const paintMix = () => {
      const types = chosen();
      if (!favour.checked || types.length < 2) {
        mix.textContent = favour.checked ? 'Tick two or more kinds for this to have an effect.' : 'Every ticked kind is equally likely.';
        return;
      }
      const w = typeWeights(getState().drills, types, Number(level.value));
      const parts = Object.entries(w).sort((a, b) => b[1] - a[1]).map(([t, v]) => `${TYPES[t]} ${Math.round(v * 100)}%`);
      mix.textContent = `Mix at level ${level.value}: ${parts.join(', ')}. ` +
        'From your accuracy at this level; a kind you have not tried yet counts as weak.';
    };
    for (const el of [favour, level, ...boxes.map((b) => b.querySelector('input'))]) el.addEventListener('change', paintMix);
    paintMix();

    const start = (e) => {
      e.preventDefault();
      const types = chosen();
      if (!types.length) {
        msg.textContent = 'Choose at least one kind of question.';
        return;
      }
      const settings = { seconds: Number(duration.value), level: Number(level.value), types, favourWeak: favour.checked };
      setDrillSettings(settings);
      showDrill(settings);
    };

    root.replaceChildren(
      h('header.page-head', h('h1', 'Mental math'),
        h('p.muted', 'A timed drill. Type each answer and press Enter. No calculator, no paper.')),
      h('form.mm-setup', { onsubmit: start },
        h('div.filters',
          h('label.filter', { for: 'mm-duration' }, 'Length', duration),
          h('label.filter', { for: 'mm-level' }, 'Level', level)),
        h('fieldset.mm-types', h('legend', 'Questions'), boxes),
        h('div.mm-favour', h('label.check', { for: 'mm-favour' }, favour, ' Favour my weakest kinds'), mix),
        h('div.row', h('button.btn.primary', { type: 'submit', 'data-action': 'mm-start' }, 'Start'), msg)),
      h('p.muted.small', 'Answers may be decimals or fractions (19/12). Estimates accept anything within the stated margin.'),
      history());
  }

  function history() {
    const drills = getState().drills;
    if (!drills.length) return h('p.muted', 'No sessions yet.');
    const recent = drills.slice(-8).reverse();
    const byType = {};
    for (const d of drills) {
      for (const [t, v] of Object.entries(d.byType || {})) {
        byType[t] = byType[t] || { asked: 0, correct: 0 };
        byType[t].asked += v.asked;
        byType[t].correct += v.correct;
      }
    }
    const typeRows = Object.entries(byType).filter(([t]) => TYPES[t])
      .sort((a, b) => a[1].correct / a[1].asked - b[1].correct / b[1].asked);
    return h('section', { 'data-role': 'mm-history' },
      h('div.table-wrap', h('table',
        h('caption', 'Recent sessions'),
        h('thead', h('tr', h('th', 'Date'), h('th', 'Length'), h('th', 'Level'), h('th.num', 'Correct'), h('th.num', 'Asked'),
          h('th.num', 'Accuracy'), h('th.num', 'Correct per minute'))),
        h('tbody', recent.map((d) => h('tr',
          h('td', d.day), h('td', fmtClock(d.seconds)), h('td', String(d.level)),
          h('td.num', d.correct), h('td.num', d.asked), h('td.num', pct(d.correct, d.asked)), h('td.num', perMinute(d))))))),
      h('div.table-wrap', h('table',
        h('caption', 'By kind of question, weakest first'),
        h('thead', h('tr', h('th', 'Kind'), h('th.num', 'Correct'), h('th.num', 'Asked'), h('th.num', 'Accuracy'))),
        h('tbody', typeRows.map(([t, v]) => h('tr',
          h('th', { scope: 'row' }, TYPES[t]), h('td.num', v.correct), h('td.num', v.asked), h('td.num', pct(v.correct, v.asked))))))));
  }

  // ---- the drill ---------------------------------------------------------------
  function showDrill(settings) {
    const started = Date.now();
    const endAt = started + settings.seconds * 1000;
    const log = [];
    let current = null;
    // Fixed at the start of the drill, from sessions before this one.
    const weights = settings.favourWeak ? typeWeights(getState().drills, settings.types, settings.level) : null;

    const clock = h('span.clock', { role: 'timer' }, fmtClock(settings.seconds));
    const score = h('span.muted', { 'data-role': 'mm-score' });
    const prompt = h('div.mm-question', { 'data-role': 'mm-question', 'aria-live': 'polite' });
    const input = h('input', { type: 'text', id: 'mm-answer', autocomplete: 'off', autocapitalize: 'off', 'aria-label': 'Your answer' });
    const feedback = h('p.mm-feedback', { role: 'status' });

    const paintScore = () => {
      const right = log.filter((l) => l.ok).length;
      score.textContent = `${right} correct · ${log.length - right} wrong`;
    };

    const next = () => {
      let q;
      do q = generate(Math.random, settings.types, settings.level, weights); while (current && q.text === current.text);
      current = q;
      prompt.replaceChildren(rich(q.text, 'prose'));
      input.value = '';
      input.focus();
    };

    const submit = (e) => {
      e.preventDefault();
      const reply = input.value.trim();
      const ok = reply !== '' && isCorrect(current, reply);
      log.push({ type: current.type, text: current.text, reply, display: current.display, ok });
      feedback.className = `mm-feedback ${ok ? 'ok' : 'no'}`;
      // Name the question the verdict belongs to: the next one is already on screen.
      feedback.replaceChildren(ok ? 'Correct.' : h('span', 'Missed: ', rich(current.text, 'prose tight inline'), ' is ', h('strong', current.display), '.'));
      paintScore();
      next();
    };

    const finish = () => {
      stop();
      const elapsed = Math.min(settings.seconds, Math.round((Date.now() - started) / 1000));
      const byType = {};
      for (const l of log) {
        byType[l.type] = byType[l.type] || { asked: 0, correct: 0 };
        byType[l.type].asked++;
        if (l.ok) byType[l.type].correct++;
      }
      const record = {
        at: new Date().toISOString(), day: today(), seconds: settings.seconds, elapsed, level: settings.level,
        types: settings.types, favourWeak: !!settings.favourWeak, asked: log.length, correct: log.filter((l) => l.ok).length, byType,
      };
      if (record.asked) addDrill(record); // an abandoned drill with no answers is not a session
      showResults(record, log);
    };

    root.replaceChildren(
      h('div.mm-bar', clock, score, h('span.spacer'),
        h('button.btn.small', { type: 'button', 'data-action': 'mm-end', onclick: finish }, 'End now')),
      h('form.mm-form', { onsubmit: submit }, prompt, input, h('button.btn.primary', { type: 'submit' }, 'Enter')),
      feedback);
    paintScore();
    next();

    timer = setInterval(() => {
      const left = (endAt - Date.now()) / 1000;
      clock.textContent = fmtClock(Math.ceil(left));
      clock.classList.toggle('over', left <= 10);
      if (left <= 0) finish();
    }, 200);
  }

  // ---- results -----------------------------------------------------------------
  function showResults(record, log) {
    const misses = log.filter((l) => !l.ok);
    const sameSettings = getState().drills.filter((d) => d.seconds === record.seconds && d.level === record.level);
    const best = Math.max(0, ...sameSettings.map((d) => d.correct));
    root.replaceChildren(
      h('header.page-head', h('h1', 'Mental math'),
        h('p', { 'data-role': 'mm-result' },
          h('strong', `${record.correct} correct`), ` out of ${record.asked} in ${fmtClock(record.elapsed)}`,
          record.asked ? ` · ${pct(record.correct, record.asked)} accuracy` : '',
          record.asked && best === record.correct && sameSettings.length > 1 ? ' · your best at these settings' : '')),
      h('div.row',
        h('button.btn.primary', { type: 'button', 'data-action': 'mm-again', onclick: () => showDrill(record) }, 'Again'),
        h('button.btn', { type: 'button', 'data-action': 'mm-setup', onclick: showSetup }, 'Change settings')),
      misses.length
        ? h('section', h('h2', `Missed (${misses.length})`),
          h('ul.mm-misses', misses.map((l) => h('li',
            rich(l.text, 'prose tight'),
            h('span', 'answer ', h('strong', l.display)),
            h('span.muted', l.reply ? `you wrote ${l.reply}` : 'skipped')))))
        : record.asked ? h('p.muted', 'No misses.') : h('p.muted', 'No questions answered, so nothing was saved.'),
      history());
  }

  showSetup();
  return { el: root, cleanup: stop, title: 'Mental math' };
}
