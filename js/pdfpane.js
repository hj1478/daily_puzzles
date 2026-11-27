// Book PDFs: you pick the file once, the browser remembers it, and pages are
// rendered locally with pdf.js. The file is read in this tab only. There is no
// server to upload it to.
//
// Chromium (File System Access API): a FileSystemFileHandle is kept in
// IndexedDB. On a later visit the browser may ask you to re-allow access with
// one click, but you do not pick the file again.
// Elsewhere (Firefox, Safari): a plain file input. The picked file is copied
// into this browser's IndexedDB so that it also only has to be picked once.

import { h } from './render.js';
import { bookOffset, getBook } from './data.js';

const DB_NAME = 'daily-puzzles';
const STORE = 'pdf';

export const fsaSupported = () => typeof window.showOpenFilePicker === 'function';

// ---- IndexedDB -------------------------------------------------------------

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idb(mode, fn) {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

const idbGet = (key) => idb('readonly', (s) => s.get(key));
const idbPut = (key, val) => idb('readwrite', (s) => s.put(val, key));
const idbDel = (key) => idb('readwrite', (s) => s.delete(key));

// ---- linking ---------------------------------------------------------------

const docCache = new Map(); // bookId -> Promise<PDFDocumentProxy>

/** What is stored for this book: null, or {kind: 'handle'|'blob', name}. */
export async function linkInfo(bookId) {
  try {
    const rec = await idbGet(bookId);
    return rec ? { kind: rec.kind, name: rec.name } : null;
  } catch {
    return null;
  }
}

export async function unlinkBook(bookId) {
  docCache.delete(bookId);
  await idbDel(bookId);
}

function pickWithInput() {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', accept: 'application/pdf,.pdf', class: 'visually-hidden', 'data-pdf-input': '' });
    document.body.append(input);
    input.addEventListener('change', () => {
      const f = input.files && input.files[0];
      input.remove();
      resolve(f || null);
    });
    input.addEventListener('cancel', () => {
      input.remove();
      resolve(null);
    });
    input.click();
  });
}

/**
 * Ask the user for the book's PDF. Must be called from a click handler.
 * Returns {kind, name} or null if they cancelled.
 */
export async function linkBook(bookId) {
  let rec = null;
  if (fsaSupported()) {
    try {
      const [handle] = await window.showOpenFilePicker({
        id: ('dp-' + bookId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32),
        multiple: false,
        types: [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }],
      });
      rec = { kind: 'handle', handle, name: handle.name };
    } catch (e) {
      if (e && e.name === 'AbortError') return null;
      // SecurityError (for example inside an iframe): fall through to the file input.
    }
  }
  if (!rec) {
    const file = await pickWithInput();
    if (!file) return null;
    rec = { kind: 'blob', blob: file, name: file.name };
  }
  docCache.delete(bookId);
  try {
    await idbPut(bookId, rec);
  } catch {
    // Storage refused (quota, private window). The link lasts for this page only.
    sessionFiles.set(bookId, rec.kind === 'blob' ? rec.blob : await rec.handle.getFile());
  }
  return { kind: rec.kind, name: rec.name };
}

const sessionFiles = new Map(); // fallback when IndexedDB cannot store the link

/**
 * Get the File for a linked book.
 * status: 'none' | 'needs-permission' | 'missing' | 'ok'
 * interactive=true may show the browser's permission prompt (needs a click).
 */
export async function openLinked(bookId, interactive = false) {
  if (sessionFiles.has(bookId)) return { status: 'ok', file: sessionFiles.get(bookId), name: sessionFiles.get(bookId).name };
  let rec;
  try {
    rec = await idbGet(bookId);
  } catch {
    rec = null;
  }
  if (!rec) return { status: 'none' };
  if (rec.kind === 'blob') return { status: 'ok', file: rec.blob, name: rec.name };
  const h_ = rec.handle;
  try {
    let perm = h_.queryPermission ? await h_.queryPermission({ mode: 'read' }) : 'granted';
    if (perm !== 'granted' && interactive && h_.requestPermission) {
      perm = await h_.requestPermission({ mode: 'read' });
    }
    if (perm !== 'granted') return { status: 'needs-permission', name: rec.name };
    return { status: 'ok', file: await h_.getFile(), name: rec.name };
  } catch {
    return { status: 'missing', name: rec.name }; // moved, renamed or deleted since it was linked
  }
}

// ---- pdf.js ----------------------------------------------------------------

let pdfjsPromise = null;
function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('../vendor/pdfjs/pdf.min.mjs').then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
      return lib;
    });
  }
  return pdfjsPromise;
}

function loadDocument(bookId, file) {
  if (!docCache.has(bookId)) {
    const p = (async () => {
      const lib = await loadPdfjs();
      const data = new Uint8Array(await file.arrayBuffer());
      return lib.getDocument({
        data,
        cMapUrl: new URL('../vendor/pdfjs/cmaps/', import.meta.url).href,
        cMapPacked: true,
        standardFontDataUrl: new URL('../vendor/pdfjs/standard_fonts/', import.meta.url).href,
      }).promise;
    })();
    p.catch(() => docCache.delete(bookId));
    docCache.set(bookId, p);
  }
  return docCache.get(bookId);
}

/**
 * Side pane for one book. `pages` are printed page numbers.
 *   createPdfPane({ bookId, citationText, pages: {problem, solution} })
 * Returns { el, goPrinted(n), showSolution(), currentPrinted(), refresh() }.
 */
export function createPdfPane({ bookId, citationText, pages }) {
  const book = getBook(bookId);
  const state = { doc: null, pdfPage: 1, zoom: 1, task: null, solutionAllowed: false, renderSeq: 0 };

  const status = h('div.pdf-status');
  const canvas = h('canvas.pdf-canvas', { 'aria-label': 'Book page' });
  const canvasWrap = h('div.pdf-scroll', { hidden: true }, canvas);
  const pageInput = h('input', { type: 'number', min: 1, class: 'pdf-page-input', 'aria-label': 'Printed page number' });
  const pageInfo = h('span.muted.small');
  const btnProblem = h('button.btn.small', { type: 'button', onclick: () => api.goPrinted(pages.problem) }, 'Problem page');
  const btnSolution = h('button.btn.small', { type: 'button', hidden: true, onclick: () => api.goPrinted(pages.solution) }, 'Solution page');
  const toolbar = h('div.pdf-toolbar', { hidden: true },
    h('button.btn.small', { type: 'button', title: 'Previous page', 'aria-label': 'Previous page', onclick: () => go(state.pdfPage - 1) }, '‹'),
    h('label.pdf-page-label', 'p.', pageInput),
    h('button.btn.small', { type: 'button', title: 'Next page', 'aria-label': 'Next page', onclick: () => go(state.pdfPage + 1) }, '›'),
    pageInfo,
    h('span.spacer'),
    btnProblem,
    btnSolution,
    h('button.btn.small', { type: 'button', title: 'Zoom out', 'aria-label': 'Zoom out', onclick: () => zoom(1 / 1.2) }, '−'),
    h('button.btn.small', { type: 'button', title: 'Zoom in', 'aria-label': 'Zoom in', onclick: () => zoom(1.2) }, '+'),
  );
  const el = h('section.pdf-pane', { 'aria-label': 'Book page viewer' }, toolbar, status, canvasWrap);

  pageInput.addEventListener('change', () => {
    const n = parseInt(pageInput.value, 10);
    if (Number.isInteger(n)) api.goPrinted(n);
  });

  function setStatus(...children) {
    status.replaceChildren(...children.flat().filter(Boolean));
    status.hidden = children.length === 0;
  }

  function showUnlinked(message) {
    state.doc = null;
    toolbar.hidden = true;
    canvasWrap.hidden = true;
    setStatus(
      h('p.cite', citationText()),
      h('p.muted', message || 'No PDF linked for this book. Use the physical book, or link your copy of the PDF.'),
      h('button.btn', { type: 'button', 'data-action': 'link-pdf', onclick: onLink }, 'Link PDF…'),
      h('p.muted.small', 'The file is opened by your browser and stays on this device. It is never uploaded.'),
    );
  }

  async function onLink() {
    const res = await linkBook(bookId);
    if (res) await api.refresh(true);
  }

  async function render() {
    if (!state.doc) return;
    const seq = ++state.renderSeq;
    if (state.task) {
      try { state.task.cancel(); } catch { /* already finished */ }
    }
    const page = await state.doc.getPage(state.pdfPage);
    if (seq !== state.renderSeq) return;
    const width = Math.max(240, canvasWrap.clientWidth - 2);
    const base = page.getViewport({ scale: 1 });
    const cssScale = (width / base.width) * state.zoom;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const vp = page.getViewport({ scale: cssScale * dpr });
    canvas.width = Math.floor(vp.width);
    canvas.height = Math.floor(vp.height);
    canvas.style.width = `${Math.floor(vp.width / dpr)}px`;
    canvas.style.height = `${Math.floor(vp.height / dpr)}px`;
    state.task = page.render({ canvasContext: canvas.getContext('2d'), viewport: vp });
    try {
      await state.task.promise;
      canvas.dataset.renderedPage = String(state.pdfPage);
    } catch (e) {
      if (!e || e.name !== 'RenderingCancelledException') throw e;
    }
  }

  function updateToolbar() {
    const off = bookOffset(bookId);
    pageInput.value = state.pdfPage - off;
    pageInfo.textContent = `PDF page ${state.pdfPage} of ${state.doc.numPages}`;
    btnSolution.hidden = !(state.solutionAllowed && pages.solution);
  }

  async function go(pdfPage) {
    if (!state.doc) return;
    state.pdfPage = Math.min(Math.max(1, pdfPage), state.doc.numPages);
    updateToolbar();
    canvasWrap.scrollTop = 0;
    await render();
  }

  function zoom(f) {
    state.zoom = Math.min(4, Math.max(0.5, state.zoom * f));
    render();
  }

  let resizeTimer = null;
  const ro = new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (state.doc && el.isConnected) render(); }, 150);
  });
  ro.observe(canvasWrap);

  const api = {
    el,
    currentPrinted: () => (state.doc ? state.pdfPage - bookOffset(bookId) : null),
    isOpen: () => !!state.doc,
    goPrinted: (printed) => go(printed + bookOffset(bookId)),
    showSolution() {
      if (state.solutionAllowed) return; // jump to the solution page once, not on every repaint
      state.solutionAllowed = true;
      if (state.doc && pages.solution) api.goPrinted(pages.solution);
      else if (state.doc) updateToolbar();
    },
    setPages(next) {
      Object.assign(pages, next);
      if (state.doc) updateToolbar();
    },
    /** Re-read the link. interactive=true may raise the browser's permission prompt. */
    async refresh(interactive = false) {
      let res;
      try {
        res = await openLinked(bookId, interactive);
      } catch {
        res = { status: 'none' };
      }
      if (res.status === 'none') return showUnlinked();
      if (res.status === 'needs-permission') {
        toolbar.hidden = true;
        canvasWrap.hidden = true;
        return setStatus(
          h('p.cite', citationText()),
          h('p.muted', `Your browser needs you to re-allow access to ${res.name}.`),
          h('button.btn', { type: 'button', 'data-action': 'allow-pdf', onclick: () => api.refresh(true) }, `Allow access to ${res.name}`),
        );
      }
      if (res.status === 'missing') {
        return showUnlinked(`${res.name} could not be opened. It may have been moved or renamed. Link it again.`);
      }
      setStatus(h('p.muted', `Opening ${res.name}…`));
      try {
        state.doc = await loadDocument(bookId, res.file);
      } catch (e) {
        return showUnlinked(`${res.name} could not be read as a PDF (${e && e.message ? e.message : 'unknown error'}).`);
      }
      const warn = book && book.pdf_pages && book.pdf_pages !== state.doc.numPages
        ? h('p.warn.small', `This PDF has ${state.doc.numPages} pages but the index was built from one with ${book.pdf_pages}. ` +
            'Pages may be off. Adjust the page offset on the Books page.')
        : null;
      setStatus(...(warn ? [warn] : []));
      toolbar.hidden = false;
      canvasWrap.hidden = false;
      await api.goPrinted(state.solutionAllowed && pages.solution ? pages.solution : pages.problem);
    },
    destroy() {
      ro.disconnect();
    },
  };

  setStatus(h('p.cite', citationText()), h('p.muted', 'Checking for a linked PDF…'));
  return api;
}
