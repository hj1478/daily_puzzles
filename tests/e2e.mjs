// End-to-end browser test. Builds the site with a fixture book, serves it, and
// drives it in headless Chromium.
//
//   node tests/e2e.mjs            run everything
//   node tests/e2e.mjs --shots    also save screenshots to tests/.tmp/shots
//
// Needs Playwright with Chromium (npm i -D playwright && npx playwright install chromium)
// and Python 3 for tools/build.py.
//
// The native file-picker dialog cannot be driven in headless Chromium, so the
// File System Access path is tested with showOpenFilePicker replaced by a
// function that returns a real FileSystemFileHandle (from the origin-private
// file system). Everything after the dialog is the real code path: storing the
// handle in IndexedDB, permission checks, reading the file, pdf.js rendering.

import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, mkdir, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeFixturePdf } from './fixture_pdf.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = path.join(ROOT, 'tests', '.tmp');
const SITE = path.join(TMP, 'site');
const PDF = path.join(TMP, 'samplebook-fixture.pdf');
const SHOTS = process.argv.includes('--shots') ? path.join(TMP, 'shots') : null;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
  '.bcmap': 'application/octet-stream', '.pfb': 'application/octet-stream' };

let passed = 0;
const failures = [];
function check(name, cond, detail = '') {
  if (cond) {
    passed++;
    console.log(`  ok    ${name}`);
  } else {
    failures.push(name);
    console.log(`  FAIL  ${name}${detail ? '  -> ' + detail : ''}`);
  }
}

function serve() {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    let file = path.join(SITE, decodeURIComponent(url.pathname));
    if (!file.startsWith(SITE)) return res.writeHead(403).end();
    if (url.pathname.endsWith('/')) file = path.join(file, 'index.html');
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' }).end(body);
    } catch {
      res.writeHead(404).end('not found');
    }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

async function canvasInk(page) {
  // Fraction of non-white pixels: a rendered page of text is well above zero.
  return page.evaluate(() => {
    const c = document.querySelector('.pdf-canvas');
    if (!c || !c.width) return 0;
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let ink = 0;
    for (let i = 0; i < d.length; i += 16) if (d[i] < 200 || d[i + 1] < 200 || d[i + 2] < 200) ink++;
    return ink / (d.length / 16);
  });
}

const renderedPage = (page, n) =>
  page.waitForFunction((want) => document.querySelector('.pdf-canvas')?.dataset.renderedPage === String(want), n, { timeout: 15000 })
    .then(() => true).catch(() => false);

async function shot(page, name) {
  if (!SHOTS) return;
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true });
}

async function main() {
  await rm(TMP, { recursive: true, force: true });
  await mkdir(TMP, { recursive: true });
  if (SHOTS) await mkdir(SHOTS, { recursive: true });
  execFileSync('python3', ['tools/build.py', '--site', SITE, '--extra-index', 'tests/fixtures/samplebook.json'], { cwd: ROOT, stdio: 'inherit' });
  execFileSync('python3', ['tools/build.py'], { cwd: ROOT }); // leave /data without the fixture book
  await makeFixturePdf(PDF);
  const problems = JSON.parse(readFileSync(path.join(SITE, 'data', 'problems.json'), 'utf8'));
  const original = new Map(problems.map((p) => [p.id, p]));

  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();
  const errors = [];
  const newPage = async (ctx) => {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()}`));
    page.on('response', (r) => { if (r.status() >= 400) errors.push(`HTTP ${r.status()}: ${r.url()}`); });
    return page;
  };
  const go = async (page, day, hash) => {
    await page.goto(`${base}?date=${day}${hash}`);
    await page.reload(); // a hash-only change does not reload; make sure the date override applies
    await page.waitForSelector('#app[data-view]');
  };
  const dailyIds = (page) => page.$$eval('[data-list=daily] a.card', (as) => as.map((a) => a.dataset.id));

  // ---------------------------------------------------------------- daily view
  console.log('Daily view');
  const D0 = '2026-03-02';
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const page = await newPage(ctx);
  await go(page, D0, '#/today');
  const ids = await dailyIds(page);
  check('three problems', ids.length === 3, JSON.stringify(ids));
  check('mix of original and book', ids.some((i) => original.has(i)) && ids.some((i) => i.startsWith('samplebook-')), JSON.stringify(ids));
  await page.reload();
  check('same set after reload', JSON.stringify(await dailyIds(page)) === JSON.stringify(ids));
  const ctxB = await browser.newContext();
  const pageB = await newPage(ctxB);
  await go(pageB, D0, '#/today');
  check('same set in a fresh browser (deterministic from the date)', JSON.stringify(await dailyIds(pageB)) === JSON.stringify(ids));
  await go(pageB, '2026-03-03', '#/today');
  const idsNext = await dailyIds(pageB);
  check('a different date gives a valid set', idsNext.length === 3);
  await ctxB.close();
  await shot(page, '01-today');

  // ------------------------------------------------------- original solve flow
  console.log('Solve flow (original problem)');
  const pid = ids.find((i) => original.has(i));
  const prob = original.get(pid);
  await page.click(`a.card[data-id="${pid}"]`);
  await page.waitForSelector('.solve');
  check('statement rendered', (await page.textContent('.statement')).length > 40);
  const usesMath = prob.statement.includes('\\(');
  check('KaTeX renders math in the statement', !usesMath || (await page.locator('.statement .katex').count()) > 0);
  check('no raw TeX delimiters left in the page', !(await page.textContent('.solve')).includes('\\('));
  check('template hidden before answering', !(await page.locator('[data-role=template]').isVisible()));
  check('cue hidden before answering', !(await page.locator('[data-role=cue]').isVisible()));
  check('solution hidden before answering', !(await page.locator('.reveal').isVisible()));
  const clock0 = await page.textContent('.clock');
  check('20-minute timer shown', /^(20:00|19:5\d)$/.test(clock0), clock0);
  await page.waitForTimeout(2200);
  const clock1 = await page.textContent('.clock');
  check('timer counts down', clock1 !== clock0 && /^19:5\d$/.test(clock1), `${clock0} -> ${clock1}`);
  await page.click('[data-action=skip-timer]');
  check('timer can be skipped', !(await page.locator('.timer').isVisible()));
  await page.click('[data-action=hint]');
  await page.click('[data-action=hint]');
  check('two hints shown after two clicks', (await page.locator('.hints li').count()) === 2);
  await shot(page, '02-working');
  await page.fill('#answer', '0.123456');
  await page.reload();
  await page.waitForSelector('.solve');
  check('in-progress state survives a reload', (await page.inputValue('#answer')) === '0.123456' && (await page.locator('.hints li').count()) === 2);
  await page.click('[data-action=submit]');
  await page.waitForSelector('.reveal:not([hidden])');
  check('template revealed after answering', (await page.textContent('[data-role=template]')).trim().length > 3);
  check('cue revealed after answering', (await page.textContent('[data-role=cue]')).trim().length > 10);
  check('solution shown', (await page.textContent('.reveal')).includes('Solution'));
  const verdict = await page.textContent('.verdict');
  check('wrong answer flagged (single-number answers only)',
    typeof prob.answer.value === 'object' || verdict.includes('does not match') || verdict.includes('off'), verdict);
  check('marking disabled until a note is typed', await page.locator('[data-result=missed]').isDisabled());
  await page.fill('#note', 'the trick was indicators, the cue was an expected count');
  check('marking enabled after the note', await page.locator('[data-result=hinted]').isEnabled());
  await shot(page, '03-revealed');
  await page.click('[data-result=hinted]');
  await page.waitForSelector('.done:not([hidden])');
  check('review scheduled 7 days out', (await page.textContent('.done')).includes('March 9'), await page.textContent('.done'));

  // ------------------------------------------------------- spaced repetition
  console.log('Spaced repetition');
  const dueIds = (p) => p.$$eval('[data-list=due] a.card', (as) => as.map((a) => a.dataset.id));
  await go(page, '2026-03-08', '#/today');
  check('not due after 6 days', !(await dueIds(page)).includes(pid));
  await go(page, '2026-03-09', '#/today');
  check('due after 7 days', (await dueIds(page)).includes(pid));
  const solveClean = async (day) => {
    await go(page, day, `#/problem/${pid}`);
    await page.fill('#answer', '1');
    await page.click('[data-action=submit]');
    await page.fill('#note', 'review');
    await page.click('[data-result=solved]');
    await page.waitForSelector('.done:not([hidden])');
    return page.textContent('.done');
  };
  check('clean 7-day review schedules 21 days', (await solveClean('2026-03-09')).includes('March 30'));
  await go(page, '2026-03-29', '#/today');
  check('not due after 20 days', !(await dueIds(page)).includes(pid));
  await go(page, '2026-03-30', '#/today');
  check('due after 21 days', (await dueIds(page)).includes(pid));
  check('clean 21-day review retires the problem', (await solveClean('2026-03-30')).includes('No review scheduled'));

  // ------------------------------------------------- weighting toward misses
  console.log('Weighting');
  const weighting = await page.evaluate(async () => {
    const { computeDaily } = await import('./js/select.js');
    const { allItems } = await import('./js/data.js');
    const items = allItems();
    const target = items.find((it) => it.kind === 'original').template;
    const sameTpl = items.filter((it) => it.template === target);
    const mk = (n) => ({ attempts: Array.from({ length: n }, (_, i) => ({ id: sameTpl[0].id, result: 'missed', day: '2026-01-01', at: `2026-01-01T00:00:0${i}Z` })), srs: {}, daily: {}, corrections: { entries: {}, offsets: {} } });
    let base = 0, missed = 0;
    for (let d = 1; d <= 300; d++) {
      const day = `d${d}`;
      const count = (state) => computeDaily(day, items, state).filter((id) => items.find((it) => it.id === id).template === target && id !== sameTpl[0].id).length;
      base += count(mk(0));
      missed += count(mk(3));
    }
    return { base, missed, others: sameTpl.length - 1 };
  });
  check('a missed template is drawn more often', weighting.others === 0 || weighting.missed > weighting.base, JSON.stringify(weighting));

  // ---------------------------------------------------------- stats and data
  console.log('Stats, export, import');
  await go(page, '2026-03-30', '#/stats');
  const statsText = await page.textContent('.page');
  check('stats show attempts and the cue note', statsText.includes('the trick was indicators') && (await page.locator('table.stats tbody tr').count()) >= 2);
  check('streak tile present', statsText.includes('current streak'));
  await shot(page, '04-stats');

  // --------------------------------------------------- book: no PDF linked
  console.log('Book problem without a PDF');
  await go(page, D0, '#/problem/samplebook-2');
  await page.waitForSelector('[data-action=link-pdf]');
  const paneText = await page.textContent('.pdf-pane');
  check('citation shown when no PDF is linked', paneText.includes('Sample, problem 2, p. 2'), paneText);
  check('no hints for book problems', (await page.locator('[data-action=hint]').count()) === 0);
  await shot(page, '05-book-unlinked');

  // --------------------------------- book: File System Access path (handle kept)
  console.log('PDF picker: File System Access API');
  const pdfBytes = [...readFileSync(PDF)];
  await page.evaluate(async (bytes) => {
    const dir = await navigator.storage.getDirectory();
    const fh = await dir.getFileHandle('samplebook.pdf', { create: true });
    const w = await fh.createWritable();
    await w.write(new Uint8Array(bytes));
    await w.close();
  }, pdfBytes);
  // Stand-in for the native dialog only: returns a real FileSystemFileHandle.
  await ctx.addInitScript(() => {
    window.__pickerCalls = 0;
    window.showOpenFilePicker = async () => {
      window.__pickerCalls++;
      const dir = await navigator.storage.getDirectory();
      return [await dir.getFileHandle('samplebook.pdf')];
    };
  });
  await page.reload();
  await page.waitForSelector('[data-action=link-pdf]');
  await page.click('[data-action=link-pdf]');
  check('problem page rendered (printed 2 + offset 2 = PDF page 4)', await renderedPage(page, 4));
  check('canvas has ink', (await canvasInk(page)) > 0.005, String(await canvasInk(page)));
  check('picker opened once', (await page.evaluate(() => window.__pickerCalls)) === 1);
  const stored = await page.evaluate(() => new Promise((res) => {
    const r = indexedDB.open('daily-puzzles');
    r.onsuccess = () => {
      const g = r.result.transaction('pdf').objectStore('pdf').get('samplebook');
      g.onsuccess = () => res({ kind: g.result?.kind, isHandle: g.result?.handle instanceof FileSystemFileHandle });
    };
  }));
  check('FileSystemFileHandle stored in IndexedDB', stored.kind === 'handle' && stored.isHandle, JSON.stringify(stored));
  await shot(page, '06-book-linked');
  await page.reload();
  check('after reload the page renders without picking again', (await renderedPage(page, 4)) && (await page.evaluate(() => window.__pickerCalls)) === 0);
  check('solution button hidden while working', !(await page.getByRole('button', { name: 'Solution page' }).isVisible()));

  await page.click('button[title="Next page"]');
  check('next page works', await renderedPage(page, 5));
  await page.fill('.pdf-page-input', '1');
  await page.press('.pdf-page-input', 'Enter');
  check('jump to printed page 1 = PDF page 3', await renderedPage(page, 3));

  console.log('Index corrections');
  await page.click('details.fix summary');
  check('template editing locked before answering', !(await page.locator('#fix-template').isVisible()));
  await page.fill('#fix-problem-page', '3');
  await page.click('[data-action=save-fix]');
  check('corrected page shown in the citation', (await page.textContent('[data-role=citation]')).includes('p. 3'));
  check('viewer follows the corrected page', await renderedPage(page, 5));

  await page.click('[data-action=give-up]');
  await page.waitForSelector('.reveal:not([hidden])');
  check('solution page shown after giving up (printed 5 = PDF page 7)', await renderedPage(page, 7));
  check('template revealed for the book problem', (await page.textContent('[data-role=template]')).includes('Pigeonhole'));
  await page.selectOption('#fix-template', 'complement-counting');
  await page.click('[data-action=save-fix]');
  check('corrected template shown', (await page.textContent('[data-role=template]')).includes('complement'));
  await shot(page, '07-book-solution');
  await page.fill('#note', 'the trick was pairing, the cue was a guarantee');
  await page.click('[data-result=missed]');
  await page.waitForSelector('.done:not([hidden])');

  // Permission lapsed between visits: one click to re-allow, no second pick.
  await ctx.addInitScript(() => {
    let granted = false;
    FileSystemFileHandle.prototype.queryPermission = async () => (granted ? 'granted' : 'prompt');
    FileSystemFileHandle.prototype.requestPermission = async () => { granted = true; return 'granted'; };
  });
  await go(page, D0, '#/problem/samplebook-1');
  await page.waitForSelector('[data-action=allow-pdf]');
  check('asks to re-allow access when permission has lapsed', true);
  await page.click('[data-action=allow-pdf]');
  check('renders after re-allowing, without the picker', (await renderedPage(page, 3)) && (await page.evaluate(() => window.__pickerCalls)) === 0);

  console.log('Export and import');
  await go(page, D0, '#/data');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-action=export]')]);
  const exportPath = path.join(TMP, 'export.json');
  await download.saveAs(exportPath);
  const exported = JSON.parse(readFileSync(exportPath, 'utf8'));
  check('export has attempts with notes', exported.attempts.length === 4 && exported.attempts.some((a) => a.note.includes('indicators')));
  check('export has the review schedule', exported.srs['samplebook-2']?.stage === 1);
  check('export has the index corrections', exported.corrections.entries['samplebook-2']?.problem_page === 3 &&
    exported.corrections.entries['samplebook-2']?.template === 'complement-counting', JSON.stringify(exported.corrections));

  const ctx2 = await browser.newContext({ viewport: { width: 1100, height: 850 } });
  // ----------------------------- fallback path: no File System Access API at all
  await ctx2.addInitScript(() => { delete window.showOpenFilePicker; });
  const page2 = await newPage(ctx2);
  await go(page2, D0, '#/data');
  await page2.setInputFiles('#import-file', exportPath);
  await page2.click('[data-action=import-merge]');
  await page2.waitForFunction(() => document.querySelector('.status-line')?.textContent.includes('Imported'));
  await go(page2, D0, '#/stats');
  check('import restores attempts in another browser', (await page2.textContent('.page')).includes('the trick was pairing'));
  await go(page2, D0, '#/problem/samplebook-2');
  await page2.waitForSelector('[data-action=link-pdf]');
  check('import restores index corrections', (await page2.textContent('[data-role=citation]')).includes('p. 3'));

  console.log('PDF picker: plain file input fallback');
  const [chooser] = await Promise.all([page2.waitForEvent('filechooser'), page2.click('[data-action=link-pdf]')]);
  await chooser.setFiles(PDF);
  check('fallback: page rendered from the picked file', await renderedPage(page2, 5));
  check('fallback: canvas has ink', (await canvasInk(page2)) > 0.005);
  await page2.reload();
  check('fallback: still linked after reload', await renderedPage(page2, 5));
  await go(page2, D0, '#/books');
  await page2.waitForSelector('[data-action=unlink]');
  check('Books page shows the link', (await page2.textContent('.book')).includes('samplebook-fixture.pdf'));
  await shot(page2, '08-books');
  await page2.click('[data-action=unlink]');
  await page2.waitForSelector('[data-action=link-pdf]');
  await go(page2, D0, '#/problem/samplebook-2');
  await page2.waitForSelector('.pdf-pane [data-action=link-pdf]');
  check('unlink returns to the citation', (await page2.textContent('.pdf-pane')).includes('Sample, problem 2, p. 3'));

  // No upload: every request went to the local test server.
  const foreign = [];
  page2.on('request', (r) => { if (!r.url().startsWith(base) && !r.url().startsWith('blob:') && !r.url().startsWith('data:')) foreign.push(r.url()); });
  const [chooser2] = await Promise.all([page2.waitForEvent('filechooser'), page2.click('.pdf-pane [data-action=link-pdf]')]);
  await chooser2.setFiles(PDF);
  await renderedPage(page2, 5);
  check('linking a PDF makes no request to any other origin', foreign.length === 0, foreign.join(', '));

  // ------------------------------------------------------------- other pages
  console.log('Other pages');
  for (const [hash, text] of [['#/browse', 'Browse'], ['#/resources', 'Jane Street'], ['#/books', 'Sample Workbook']]) {
    await go(page2, D0, hash);
    check(`${hash} renders`, (await page2.textContent('#app')).includes(text));
  }
  await go(page2, D0, '#/browse');
  await page2.selectOption('[data-filter=status]', 'new');
  check('browse hides templates of problems not yet attempted',
    (await page2.$$eval('tbody tr td:last-child', (tds) => tds.every((td) => td.textContent.includes('hidden')))));
  await shot(page2, '09-browse');

  // --------------------------------------------------------------- mental math
  console.log('Mental math drill');
  await go(page2, D0, '#/mentalmath');
  await page2.selectOption('#mm-level', '1');
  for (const box of await page2.locator('.mm-types input').all()) await box.uncheck();
  await page2.click('[data-action=mm-start]');
  check('needs at least one kind of question', (await page2.locator('[data-role=mm-question]').count()) === 0);
  await page2.locator('.mm-types input[value=multiply]').check();
  await page2.click('[data-action=mm-start]');
  await page2.waitForSelector('[data-role=mm-question] .katex');
  const readProduct = async () => {
    const texSrc = await page2.locator('[data-role=mm-question] annotation').first().textContent();
    const m = /^(\d+) \\times (\d+)$/.exec(texSrc.trim());
    return m ? Number(m[1]) * Number(m[2]) : null;
  };
  const p1 = await readProduct();
  check('question is a level-1 product', p1 !== null);
  await page2.fill('#mm-answer', String(p1));
  await page2.press('#mm-answer', 'Enter');
  check('a right answer is marked correct', (await page2.textContent('.mm-feedback')).includes('Correct'));
  const p2 = await readProduct();
  await page2.fill('#mm-answer', String(p2 + 1));
  await page2.press('#mm-answer', 'Enter');
  check('a wrong answer shows the right one', (await page2.textContent('.mm-feedback')).includes(String(p2)));
  check('score counts both', (await page2.textContent('[data-role=mm-score]')) === '1 correct · 1 wrong');
  const clockA = await page2.textContent('.mm-bar .clock');
  await page2.waitForTimeout(1300);
  check('drill clock counts down', (await page2.textContent('.mm-bar .clock')) !== clockA);
  await page2.click('[data-action=mm-end]');
  check('result summarises the session', (await page2.textContent('[data-role=mm-result]')).includes('1 correct out of 2'));
  check('missed question listed with its answer', (await page2.textContent('.mm-misses')).includes(String(p2)));
  const drillState = await page2.evaluate(async () => (await import('./js/store.js')).exportData());
  check('session saved and included in the export', drillState.drills.length === 1 && drillState.drills[0].byType.multiply.asked === 2);
  await page2.reload();
  await page2.waitForSelector('[data-role=mm-history]');
  check('history survives a reload and remembers settings',
    (await page2.textContent('[data-role=mm-history]')).includes('50%') && (await page2.inputValue('#mm-level')) === '1');
  await shot(page2, '13-mentalmath');
  // Favour my weakest kinds: off by default, remembered once switched on.
  check('favouring weak kinds is off by default', !(await page2.isChecked('#mm-favour')) &&
    (await page2.textContent('[data-role=mm-mix]')).includes('equally likely'));
  await page2.evaluate(async () => {
    const { addDrill } = await import('./js/store.js');
    addDrill({ at: '2026-03-01T10:00:00.000Z', day: '2026-03-01', seconds: 120, elapsed: 120, level: 1, types: ['multiply', 'fractions'],
      asked: 60, correct: 34, byType: { multiply: { asked: 30, correct: 30 }, fractions: { asked: 30, correct: 4 } } });
  });
  await page2.reload();
  await page2.waitForSelector('.mm-setup');
  await page2.locator('.mm-types input[value=fractions]').check();
  await page2.check('#mm-favour');
  const mixText = await page2.textContent('[data-role=mm-mix]');
  const share = (name) => Number((new RegExp(`${name} (\\d+)%`).exec(mixText) || [])[1]);
  check('the mix shown favours the weak kind', share('Fractions') > 65 && share('Multiply') < 35 && share('Fractions') + share('Multiply') === 100, mixText);
  await page2.click('[data-action=mm-start]');
  await page2.waitForSelector('[data-role=mm-question] .katex');
  const kindsSeen = { fractions: 0, multiply: 0 };
  for (let i = 0; i < 60; i++) {
    const texSrc = await page2.locator('[data-role=mm-question] annotation').first().textContent();
    kindsSeen[texSrc.includes('dfrac') ? 'fractions' : 'multiply']++;
    await page2.press('#mm-answer', 'Enter');
  }
  check('the drill draws the weak kind more often', kindsSeen.fractions > kindsSeen.multiply + 10, JSON.stringify(kindsSeen));
  await page2.click('[data-action=mm-end]');
  await page2.click('[data-action=mm-setup]');
  check('the setting is remembered', await page2.isChecked('#mm-favour'));
  await page2.uncheck('#mm-favour');
  await page2.locator('.mm-types input[value=fractions]').uncheck();

  // The drill ends by itself when time runs out.
  await page2.clock.install();
  await page2.click('[data-action=mm-start]');
  await page2.waitForSelector('[data-role=mm-question] .katex');
  await page2.clock.fastForward(121_000);
  await page2.waitForSelector('[data-role=mm-result]');
  check('drill ends when the time is up', true);

  // --------------------------------------------------------------- Jane Street
  console.log('Jane Street section');
  await go(page2, D0, '#/janestreet');
  const extCount = await page2.locator('li.ext').count();
  check('lists the archive (100+ puzzles)', extCount > 100, String(extCount));
  const links = await page2.$$eval('li.ext a.ext-title', (as) => as.map((a) => a.href));
  check('every puzzle links to janestreet.com', links.every((u) => u.startsWith('https://www.janestreet.com/puzzles/')));
  const firstId = await page2.locator('li.ext').first().getAttribute('data-id');
  await page2.locator('li.ext').first().locator('[data-role=status]').selectOption('solved');
  await page2.locator('li.ext').first().locator('[data-role=note]').fill('the trick was parity');
  await page2.locator('li.ext').first().locator('[data-role=note]').press('Tab');
  await page2.reload();
  await page2.waitForSelector('li.ext');
  check('status and note persist', (await page2.locator(`li.ext[data-id="${firstId}"] [data-role=status]`).inputValue()) === 'solved' &&
    (await page2.locator(`li.ext[data-id="${firstId}"] [data-role=note]`).inputValue()) === 'the trick was parity');
  await page2.selectOption('[data-filter=status]', 'solved');
  check('status filter works', (await page2.locator('li.ext').count()) === 1);
  check('summary counts solved puzzles', (await page2.textContent('.page-head')).includes('1 solved'));
  const exp2 = await page2.evaluate(async () => (await import('./js/store.js')).exportData());
  check('export includes Jane Street status', exp2.external[firstId]?.status === 'solved');
  await page2.selectOption('[data-filter=status]', '');
  await shot(page2, '11-janestreet');
  await go(page2, D0, '#/today');
  check('Jane Street puzzles stay out of the daily set', (await dailyIds(page2)).every((i) => !i.startsWith('js-')));

  // Every field of every problem must render: no KaTeX errors, no stray delimiters.
  const renderReport = await page2.evaluate(async () => {
    const { richText } = await import('./js/render.js');
    const problems = await (await fetch('data/problems.json')).json();
    const bad = [];
    for (const p of problems) {
      const fields = { statement: p.statement, solution: p.solution, cue: p.cue, answer: p.answer.text };
      p.hints.forEach((t, i) => { fields[`hint ${i + 1}`] = t; });
      for (const [name, text] of Object.entries(fields)) {
        const div = document.createElement('div');
        div.innerHTML = richText(text);
        const shown = div.querySelectorAll('.katex-html');
        const raw = [...div.childNodes].map((n) => n.cloneNode(true));
        raw.forEach((n) => n.querySelectorAll && n.querySelectorAll('.katex').forEach((k) => k.remove()));
        const plain = raw.map((n) => n.textContent).join(' ');
        if (div.querySelector('.katex-error') || div.querySelector('[style*="color:#cc0000"]') || /\\[(\[)\]]|\\\$/.test(plain)) bad.push(`${p.id}: ${name}`);
        void shown;
      }
    }
    return { count: problems.length, bad };
  });
  check(`all ${renderReport.count} problems render without TeX errors`, renderReport.count >= 60 && renderReport.bad.length === 0, renderReport.bad.join(', '));

  const phone = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const page3 = await newPage(phone);
  await go(page3, D0, `#/problem/${pid}`);
  await page3.waitForSelector('.solve');
  check('no horizontal scroll at phone width', await page3.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await shot(page3, '10-phone');

  check('no console errors, page errors or failed requests', errors.length === 0, errors.slice(0, 5).join(' | '));

  await browser.close();
  server.close();
  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) {
    for (const f of failures) console.log(`  - ${f}`);
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
