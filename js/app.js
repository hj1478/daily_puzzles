import { loadData } from './data.js';
import { h } from './render.js';
import { todayView, browseView, statsView, booksView, resourcesView, dataView } from './views/pages.js';
import { externalView } from './views/external.js';
import { mentalMathView } from './views/mentalmath.js';
import { problemView } from './views/problem.js';

const routes = {
  today: todayView,
  browse: browseView,
  stats: statsView,
  books: booksView,
  mentalmath: mentalMathView,
  janestreet: () => externalView('Jane Street'),
  resources: resourcesView,
  data: dataView,
};

const app = document.getElementById('app');
let cleanup = null;

function route() {
  const [, name = 'today', ...rest] = location.hash.replace(/^#/, '').split('/');
  if (cleanup) {
    try { cleanup(); } catch { /* a view that fails to tidy up must not block navigation */ }
    cleanup = null;
  }
  let view;
  try {
    view = name === 'problem'
      ? problemView(decodeURIComponent(rest.join('/')))
      : (routes[name] || todayView)();
  } catch (e) {
    console.error(e);
    view = { el: h('div.page', h('h1', 'Something went wrong'), h('pre', String(e && e.stack ? e.stack : e))) };
  }
  cleanup = view.cleanup || null;
  app.replaceChildren(view.el);
  app.dataset.view = name;
  document.title = view.title ? `${view.title} · Daily Puzzles` : 'Daily Puzzles';
  for (const a of document.querySelectorAll('#nav a')) {
    const on = a.getAttribute('href') === `#/${name}`;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  window.scrollTo(0, 0);
}

async function start() {
  try {
    await loadData();
  } catch (e) {
    app.replaceChildren(h('div.page', h('h1', 'Could not load the problems'), h('p', String(e.message || e))));
    return;
  }
  window.addEventListener('hashchange', route);
  route();
}

start();
