// Builds a small PDF with known page numbers for the tests. The text is written
// for this purpose; it is not taken from any book. PDF page = printed page + 2.
import { createRequire } from 'node:module';

// require() rather than import so a globally installed Playwright (NODE_PATH) is found too.
const { chromium } = createRequire(import.meta.url)('playwright');

const pages = [
  ['', 'Sample Workbook', 'A test fixture. Front matter has no page number.'],
  ['', 'Contents', 'Chapter 1 Counting. Chapter 2 Chance. Solutions.'],
  ['1', 'Chapter 1. Counting', 'Problem 1. Twelve identical tokens are shared among four desks so that every desk gets at least two tokens. How many ways are there to do this?'],
  ['2', 'Chapter 1. Counting', 'Problem 2. How many whole numbers from one to twenty must be chosen to be sure that some two of the chosen numbers add up to twenty-one?'],
  ['3', 'Chapter 2. Chance', 'Problem 3. One analyst runs nine fair trials and another runs eight. Find the chance that the first analyst has strictly more successes. Problem 4. A favourable wager is repeated many times. What fraction of the bankroll should be staked?'],
  ['4', 'Solutions', 'Solution 1. Give two tokens to each desk first, then share the remaining four freely.'],
  ['5', 'Solutions', 'Solution 2. Pair the numbers that add up to twenty-one and count the pairs.'],
  ['6', 'Solutions', 'Solution 3. Compare the first eight trials of each analyst and use symmetry for the last one.'],
];

export async function makeFixturePdf(outPath) {
  const html = `<!doctype html><meta charset="utf-8"><style>
    @page { size: 6in 9in; margin: 0 }
    body { margin: 0; font: 14pt Georgia, serif }
    section { height: 9in; padding: 0.9in 0.8in; box-sizing: border-box; page-break-after: always; position: relative }
    h1 { font-size: 18pt } .n { position: absolute; bottom: 0.5in; left: 0; right: 0; text-align: center }
  </style>${pages.map(([n, head, body]) => `<section><h1>${head}</h1><p>${body}</p><div class="n">${n}</div></section>`).join('')}`;
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent(html);
  await page.pdf({ path: outPath, preferCSSPageSize: true, printBackground: true });
  await browser.close();
  return pages.length;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = process.argv[2];
  if (!out) throw new Error('usage: node tests/fixture_pdf.mjs <out.pdf>');
  console.log(`${await makeFixturePdf(out)} pages -> ${out}`);
}
