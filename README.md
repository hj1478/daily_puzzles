# Daily Puzzles

Three quant-style practice problems a day, as a static site on GitHub Pages. The aim is to train
recognition of problem *templates*: every problem carries a template tag and a one-line cue (the
feature that should have told you which technique to use), and both stay hidden until you have
answered or given up.

- 60 original problems in `/problems`, 15 each in probability, combinatorics, estimation and
  betting, 5 per difficulty level in each.
- Every numeric answer is recomputed by a Python script in `/verify`. CI fails on a mismatch.
- Problems from books you own are referenced through a metadata-only index in `/index`. The site
  shows the page from your own PDF, read locally by your browser.
- Plain HTML, CSS and ES modules. No framework, no backend, no build step for the code. KaTeX and
  pdf.js are vendored in `/vendor`.

## Run locally

```bash
pip install -r requirements.txt
```

```bash
python tools/build.py
```

```bash
python -m http.server 8000
```

Open <http://localhost:8000>. `tools/build.py` bundles `/problems`, `/index` and `templates.json`
into `/data` (git-ignored); rerun it after editing a problem or an index. The site must be served
over HTTP, not opened as a file, because it uses ES modules.

`?date=2026-03-02` previews another day's set, for example `http://localhost:8000/?date=2026-03-02`.

## Deploy

1. On GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**. This is a
   one-time step and the workflow cannot do it for you.
2. Push to the default branch.

`.github/workflows/ci.yml` then runs, in order: the PDF guard, schema validation, answer
verification, the build, and the Pages deployment. Other branches and pull requests run everything
except the deployment.

## Add a problem

1. Create `problems/<id>.json`. The file name must equal the `id`.

   | Field | Meaning |
   | --- | --- |
   | `id` | lower-case words joined by hyphens, e.g. `prob-16-two-urns` |
   | `title` | describes the surface of the problem, never the technique |
   | `category` | `probability`, `combinatorics`, `estimation` or `betting` |
   | `template` | a key from `templates.json`; add a new one there if needed |
   | `difficulty` | 1, 2 or 3 |
   | `statement` | text; `\( \)` and `\[ \]` for math, blank line between paragraphs, `*emphasis*` |
   | `hints` | exactly 3, each stronger than the last |
   | `answer` | `{"text": "...", "value": ...}`, see below |
   | `solution` | worked solution |
   | `cue` | what feature of the problem signals the technique |
   | `verify` | `verify/<id>.py` |

   `answer.value` is what CI checks: a number, a fraction string such as `"3/19"`, or an object of
   those when the problem has several parts. Estimation problems add `estimate` (what the mental
   method gives) and `accept` (the relative band, e.g. `0.1`); CI checks that the estimate is within
   that band of `value`, and the site uses the same band to judge your answer. Probabilities and
   percentages are stored as fractions of 1.

2. Write `verify/<id>.py` with a `compute()` function. Use a method that is independent of the
   solution wherever possible: enumerate, simulate, or solve numerically.

   ```python
   from itertools import combinations
   from common import exact, monte_carlo, rng

   def compute():
       return exact(sum(1 for c in combinations(range(15), 4) if ...))
       # or: return monte_carlo(samples)   # a 1-D array of i.i.d. draws; uses a fixed seed via rng()
   ```

3. Check it.

   ```bash
   python tools/validate.py && python tools/verify.py <id>
   ```

The tolerances (`1e-9` relative for exact results, 4 standard errors for simulations, and a cap on
simulation noise) are fixed in `tools/verify.py` for all problems. If a check fails, the problem or
its stated answer is wrong. Fix that.

## Add a book

Your PDFs are never committed. `/private` is git-ignored, `*.pdf` is git-ignored, and
`tools/guard_no_pdf.sh` fails CI if a PDF (by extension or by file header) or anything under
`/private` is tracked. CI can only catch a PDF *after* it has been pushed, which in a public repo is
too late, so also enable the pre-commit hook once per clone:

```bash
git config core.hooksPath .githooks
```

Then, for each book:

1. Put the PDF at `private/books/<book>.pdf`.

2. Extract per-page text, and page images if it is a scan. Output goes to `private/work/<book>/`.

   ```bash
   pip install -r requirements-index.txt
   ```

   ```bash
   python tools/pdf_pages.py private/books/<book>.pdf --render
   ```

   It prints the page count, whether there is a text layer, and a guess at the page offset.

3. Write `index/<book>.json`, **one chapter first**, and review it before doing the rest. (The numbers in this example are placeholders, not real page references.)

   ```json
   {
     "book": "mosteller",
     "source": "Mosteller",
     "title": "Fifty Challenging Problems in Probability",
     "author": "Frederick Mosteller",
     "page_offset": 12,
     "pdf_pages": 104,
     "entries": [
       {
         "id": "mosteller-12",
         "source": "Mosteller",
         "chapter": "Problems",
         "problem": "12",
         "problem_page": 34,
         "solution_page": 78,
         "category": "probability",
         "template": "first-step-analysis",
         "difficulty": 2,
         "cue": "One line, in your own words, on what signals the technique."
       }
     ]
   }
   ```

   Pages are *printed* page numbers. `page_offset` is per book: PDF page = printed page +
   `page_offset`. `solution_page` may be `null`.

   The index is metadata only. Do not put problem statements or solutions in it, or anywhere else
   in the repo. `tools/validate.py` rejects unknown fields and cues longer than 160 characters.

4. Check the index against the PDF. This runs locally only.

   ```bash
   python tools/check_index.py index/<book>.json --pdf private/books/<book>.pdf --sample 10
   ```

   For a PDF with a text layer it checks the page offset against printed page numbers, checks that
   each problem label appears on its problem page and solution page, and flags any cue that shares
   six or more consecutive words with the book. `--sample 10` lists ten random entries with the PDF
   pages to open for a spot-check by eye. For a scan only the spot-check is possible.

5. `python tools/validate.py`, commit `index/<book>.json`, push.

On the site, open **Books**, choose **Link PDF…** and pick your copy once. In Chromium browsers the
file handle is kept in IndexedDB (File System Access API); the browser may ask you to re-allow
access on a later visit, with one click and no second pick. Firefox and Safari have no such API, so
a plain file input is used and a copy of the file is kept in the browser's own storage instead.
Either way the file is read by pdf.js in the page and is never uploaded: the site has no server.
Without a linked PDF a book problem shows its citation, e.g. "Mosteller, problem 12, p. 34".

A wrong page or template tag can be fixed in the UI (open the problem, **Fix this index entry**).
Corrections are stored in localStorage and included in the export. To fold them back into the repo:

```bash
python tools/apply_corrections.py daily-puzzles-2026-03-02.json
```

## Mental math

The **Mental math** page is a timed drill (1, 2 or 5 minutes) over generated questions: add and
subtract, multiply, divide, fractions, percentages, squares and roots, and estimates, at three
levels. Questions are generated in the browser by `js/mentalmath.js`, so there is no fixed list to
memorise. Sessions are saved in localStorage and included in the export; the page shows recent
sessions and your accuracy by kind of question, weakest first. With **Favour my weakest kinds**
ticked (off by default), kinds are drawn in proportion to `1 + 3 × (1 − accuracy)` at the chosen
level, and the setup page shows the resulting mix before you start. Drills are separate from the daily
set, the stats page and the streak.

Because the questions are generated, there is no script per answer. Instead CI runs

```bash
node tests/mentalmath.test.mjs
```

which generates 4,000 questions for each kind and level and recomputes every answer with exact
rational arithmetic.

## Jane Street puzzles

The **Jane Street** page lists every puzzle in their archive, with links to the puzzle and its
solution on janestreet.com, and keeps your own status and note for each. The repo stores only that
listing (`external/janestreet.json`: month, title, URLs). The puzzles themselves are Jane Street's
and are not copied here; their pages cannot be embedded either, so each one opens in a new tab.
These puzzles are separate from the daily set. To pick up new months:

```bash
python tools/fetch_janestreet.py
```

## How the site behaves

- **Daily set.** Three problems, a deterministic function of the date and of your record at the
  moment the day is first opened; they are then frozen for that day. When a book is indexed the set
  has at least one original and one book problem. Weights favour templates you have missed (a miss
  counts 1, a hinted solve 0.5, a clean solve pays back 0.25) and problems you have not seen.
- **Solve flow.** Statement or book page → 20-minute timer (skippable) → your answer → hints
  (original problems only) → answer, solution, template and cue → a one-line note → solved / solved
  with hints / missed.
- **Spaced repetition.** A missed or hinted problem comes back after 7 days. Solve that review
  cleanly and it comes back once more after 21 days; solve that cleanly and it is retired. A miss
  or a hint at any review restarts it at 7 days.
- **Progress** lives in localStorage. **Data → Download export** writes one JSON file with
  attempts, notes, the review schedule and index corrections; import merges or replaces.

## Tests

```bash
node tests/e2e.mjs
```

Builds the site with a fixture book, generates a small PDF, and drives the site in headless
Chromium: daily selection, the solve flow, spaced repetition, stats, export and import, index
corrections, and both PDF paths. It needs Playwright (`npm i -D playwright`, then
`npx playwright install chromium`). The native file-picker dialog cannot be automated, so in the
File System Access test the dialog alone is replaced by a function returning a real file handle;
storing the handle, permission checks, reading and rendering are the real code.

## Layout

```
problems/     one JSON file per original problem
verify/       one Python script per problem; common.py has the helpers
index/        one JSON file per indexed book (metadata only)
external/     listings of puzzles on other sites (links only)
templates.json  category and template vocabulary
tools/        build, validate, verify, PDF guard, indexing helpers
js/ css/      the site
vendor/       KaTeX and pdf.js, unmodified
tests/        end-to-end test and its fixture
private/      your PDFs and working files; git-ignored, never committed
```
