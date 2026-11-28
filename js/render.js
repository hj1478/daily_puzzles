// Small DOM and text helpers. Problem text is plain text with \( \) and \[ \]
// math, *emphasis*, **strong**, and blank lines between paragraphs.

export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** h('div.card', {onclick}, child, 'text', [more]) */
export function h(tag, attrs, ...children) {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  if (attrs !== null && attrs !== undefined && (attrs instanceof Node || typeof attrs !== 'object' || Array.isArray(attrs))) {
    children.unshift(attrs);
    attrs = null;
  }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v === null || v === undefined) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'class') el.className += (el.className ? ' ' : '') + v;
    else if (k in el && k !== 'list' && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  const add = (c) => {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) c.forEach(add);
    else el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  };
  children.forEach(add);
  return el;
}

function tex(src, displayMode) {
  if (!window.katex) return `<code>${esc(src)}</code>`;
  try {
    return window.katex.renderToString(src, { displayMode, throwOnError: false, strict: 'ignore' });
  } catch {
    return `<code>${esc(src)}</code>`;
  }
}

function inline(text) {
  return esc(text.replace(/\\\$/g, '$'))
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');
}

/** Problem text -> HTML string. */
export function richText(src) {
  return String(src || '')
    .split(/\n\s*\n/)
    .map((para) => {
      const parts = para.split(/(\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\))/);
      const html = parts
        .map((part) => {
          if (part.startsWith('\\[')) return tex(part.slice(2, -2), true);
          if (part.startsWith('\\(')) return tex(part.slice(2, -2), false);
          return inline(part);
        })
        .join('');
      return `<p>${html}</p>`;
    })
    .join('');
}

export const rich = (src, cls = 'prose') => h('div', { class: cls, html: richText(src) });

export const DIFFICULTY = { 1: 'Warm-up', 2: 'Standard', 3: 'Hard' };

export function difficultyDots(d) {
  return h('span.dots', { title: `Difficulty ${d} of 3: ${DIFFICULTY[d] || ''}`, 'aria-label': `Difficulty ${d} of 3` },
    [1, 2, 3].map((i) => h(i <= d ? 'i.on' : 'i')));
}

export const RESULT_LABEL = { solved: 'Solved', hinted: 'Solved with hints', missed: 'Missed' };

export function resultBadge(result) {
  return h(`span.badge.r-${result}`, RESULT_LABEL[result] || result);
}

export function fmtClock(seconds) {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Parse "3/19", "0.158", "15.8%", "1,178", "$5.50", "1.8e19". Returns NaN if not a number. */
export function parseNumber(str) {
  const s = String(str).trim().replace(/[$,\s]/g, '').replace(/^≈|^~/, '');
  if (!s) return NaN;
  const pct = s.endsWith('%');
  const body = pct ? s.slice(0, -1) : s;
  const frac = /^(-?\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/.exec(body);
  let v;
  if (frac) v = Number(frac[1]) / Number(frac[2]);
  else if (/^-?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(body)) v = Number(body);
  else return NaN;
  return pct ? v / 100 : v;
}

export function valueToNumber(v) {
  if (typeof v === 'number') return v;
  if (typeof v === 'string') return parseNumber(v);
  return NaN;
}
