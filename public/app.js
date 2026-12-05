// Definari — vanilla, no build. Fetches terms.json, filters live.
//
// Rendering stays on DOM APIs rather than innerHTML: the definitions are
// prose from a markdown file, and a glossary that grows by editing text
// should never be one stray character away from injecting markup.

// The version the colophon shows. The page has no build step to read
// package.json, so this mirrors it, and scripts/version.test.mjs fails any
// push where the two disagree.
const VERSION = '1.2.18';

const results = document.getElementById('entries');
const searchEl = document.getElementById('search');
const catsEl = document.getElementById('cats');
const railEl = document.getElementById('rail');
const countEl = document.getElementById('count');

let terms = [];
let categories = [];
let activeCat = 'All';
let firstPaint = true;
let observer = null;

const norm = (s) => (s || '').toLowerCase();
const numeral = (i) => String(i + 1).padStart(2, '0');

// A chip names its section by the head noun, cut at the first dash, comma,
// ampersand or bracket; the rail and the chip's title carry the full name.
// Cutting at "&" as well as "," is what holds the desktop bar to one row: at
// 116 entries the two "&" names pushed it onto a second line at 1280px.
const shortLabel = (c) => c.replace(/[—–,(&].*$/, '').trim();

const slugify = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

// The rail links at these ids, so the section and its link must build them
// the same way — a mismatch fails silently, as a link that scrolls nowhere.
const sectionId = (c) => `section-${slugify(c)}`;

// Text goes in through append(), which makes Text nodes: the same guarantee as
// textContent, so nothing passed here is ever parsed as markup.
const el = (tag, className, ...kids) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...kids);
  return node;
};

// `q` is the query already lowercased, once per render rather than per term.
const matches = (t, q) => {
  if (activeCat !== 'All' && t.category !== activeCat) return false;
  if (!q) return true;
  return norm(t.term).includes(q) || norm(t.definition).includes(q) || norm(t.scope).includes(q);
};

// Wraps every occurrence of the lowercased query `q` in <mark>, building real
// text nodes so the definition text is never parsed as HTML. The empty-query
// guard is load-bearing: indexOf('') matches at every position, forever.
function highlight(text, q) {
  const frag = document.createDocumentFragment();
  if (!q) {
    frag.append(text);
    return frag;
  }
  const hay = norm(text);
  // Positions found in the lowercased copy are applied to the original, which
  // only lines up while lowercasing keeps the length. "İ" does not (it becomes
  // two code units), so draw no marks rather than draw them in the wrong place.
  if (hay.length !== text.length) {
    frag.append(text);
    return frag;
  }
  let from = 0;
  for (;;) {
    const at = hay.indexOf(q, from);
    if (at === -1) break;
    if (at > from) frag.append(text.slice(from, at));
    frag.append(el('mark', '', text.slice(at, at + q.length)));
    from = at + q.length;
  }
  if (from < text.length) frag.append(text.slice(from));
  return frag;
}

function entryNode(t, i, q) {
  const row = el('div', 'entry');
  row.id = t.id;
  row.style.setProperty('--i', Math.min(i, 24));

  const dt = el('dt', '', el('span', 'headword', highlight(t.term, q)));
  if (t.scope) dt.append(el('span', 'scope', t.scope));

  const anchor = el('a', 'anchor', '#');
  anchor.href = `#${t.id}`;
  anchor.setAttribute('aria-label', `Link to “${t.term}”`);
  dt.append(anchor);

  row.append(dt, el('dd', '', highlight(t.definition, q)));
  return row;
}

function render() {
  const q = norm(searchEl.value);
  const visible = terms.filter((t) => matches(t, q));

  countEl.textContent =
    visible.length === terms.length
      ? `${terms.length} entries · ${categories.length} categories`
      : `${visible.length} of ${terms.length} entries`;

  results.replaceChildren();
  results.classList.toggle('is-first-paint', firstPaint);
  updateRail(new Set(visible.map((t) => t.category)));

  if (!visible.length) {
    results.append(el('p', 'empty', 'No entry matches that. Try a broader word, or clear the filter.'));
    return;
  }

  const groups = new Map();
  for (const t of visible) {
    if (!groups.has(t.category)) groups.set(t.category, []);
    groups.get(t.category).push(t);
  }

  let n = 0;
  for (const [ci, cat] of categories.entries()) {
    const list = groups.get(cat);
    if (!list?.length) continue;

    const head = el(
      'h2',
      'group__head',
      el('span', 'group__n', numeral(ci)),
      el('span', '', cat),
      el('span', 'group__count', String(list.length))
    );
    const dl = el('dl');
    for (const t of list) dl.append(entryNode(t, n++, q));

    const sec = el('section', 'group', head, dl);
    sec.id = sectionId(cat);
    sec.dataset.cat = cat;
    results.append(sec);
  }

  observeSections();
}

// Built once. A click only moves aria-pressed: rebuilding the chips would
// destroy the button that was just pressed and drop keyboard focus to <body>.
function renderCats() {
  const counts = new Map();
  for (const t of terms) counts.set(t.category, (counts.get(t.category) || 0) + 1);

  for (const c of ['All', ...categories]) {
    const count = c === 'All' ? terms.length : counts.get(c);
    const btn = el('button', 'chip', shortLabel(c), el('span', 'chip__n', String(count)));
    btn.type = 'button';
    btn.title = c;
    btn.setAttribute('aria-pressed', String(c === activeCat));

    btn.addEventListener('click', () => {
      activeCat = c;
      for (const b of catsEl.children) b.setAttribute('aria-pressed', String(b === btn));
      render();
      results.classList.remove('is-refiltering');
      void results.offsetWidth; // restart the fade
      results.classList.add('is-refiltering');
    });
    catsEl.append(btn);
  }
}

function renderRail() {
  for (const [i, c] of categories.entries()) {
    const a = el('a', 'rail__item', el('span', 'rail__n', numeral(i)), el('span', 'rail__name', c));
    a.href = `#${sectionId(c)}`;
    a.dataset.cat = c;
    railEl.append(a);
  }
}

// Sections come and go as the list is filtered; dim the ones with nothing in
// them so the rail always describes what is actually on screen. The dimming
// and pointer-events live in CSS on [aria-disabled] — but pointer-events only
// stops the mouse, and an anchor keeps its place in the tab order, so the
// keyboard has to be taken out of the link explicitly here.
function updateRail(present) {
  for (const a of railEl.children) {
    const has = present.has(a.dataset.cat);
    a.tabIndex = has ? 0 : -1;
    a.setAttribute('aria-disabled', String(!has));
  }
}

function observeSections() {
  observer?.disconnect();
  const seen = new Map();
  observer = new IntersectionObserver(
    (records) => {
      for (const r of records) seen.set(r.target.dataset.cat, r.isIntersecting);
      const active = categories.find((c) => seen.get(c));
      for (const a of railEl.children) a.classList.toggle('is-active', a.dataset.cat === active);
    },
    { rootMargin: '-144px 0px -70% 0px' }
  );
  for (const sec of results.querySelectorAll('.group')) observer.observe(sec);
}

// Only term entries get the centre-and-flash treatment. Section ids are in the
// same namespace and the rail links at them — those want the browser's own
// fragment scroll, which honours scroll-padding-top and parks the heading just
// below the sticky bar. Centring them instead fought that landing.
function flashTarget() {
  const raw = location.hash.slice(1);
  if (!raw) return;
  // A hand-typed or truncated hash can carry a half-written escape ("#%E0%A4%A"),
  // and decodeURIComponent throws URIError on those rather than returning null.
  let id;
  try {
    id = decodeURIComponent(raw);
  } catch {
    return;
  }
  const target = document.getElementById(id);
  if (!target?.classList.contains('entry')) return;
  for (const p of results.querySelectorAll('.is-target')) p.classList.remove('is-target');
  target.classList.add('is-target');
  target.scrollIntoView({ block: 'center', behavior: firstPaint ? 'auto' : 'smooth' });
}

searchEl.addEventListener('input', render);

// Enter in a single-input form would otherwise submit and reload the page,
// throwing away the filter. Bound here rather than as an inline onsubmit so the
// page carries no inline handlers and stays servable under a strict CSP.
document.getElementById('find').addEventListener('submit', (e) => e.preventDefault());

addEventListener('keydown', (e) => {
  const typing = /^(INPUT|TEXTAREA)$/.test(e.target.tagName);
  if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    searchEl.focus();
    searchEl.select();
  } else if (e.key === 'Escape' && typing) {
    searchEl.value = '';
    render();
    searchEl.blur();
  }
});

addEventListener('hashchange', flashTarget);

// Filled before the fetch, so the colophon names the release even when the
// glossary fails to load. The span stays hidden without JS rather than show a
// bare "· v".
document.getElementById('version').textContent = VERSION;
document.getElementById('edition').hidden = false;

try {
  const res = await fetch('./terms.json');
  if (!res.ok) throw new Error(`terms.json: ${res.status}`);
  terms = await res.json();

  const used = new Set();
  for (const t of terms) {
    const base = slugify(t.term) || 'term';
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    t.id = id;
  }

  categories = [...new Set(terms.map((t) => t.category))];
  renderCats();
  renderRail();
  render();
  flashTarget();
  firstPaint = false;
} catch (err) {
  // A visitor cannot fix a failed fetch, but the whole glossary is also one
  // static text file — point there rather than at a dead end.
  const plain = el('a', '', 'read it as plain text');
  plain.href = './llms.txt';
  results.replaceChildren(el('p', 'empty', 'The glossary didn’t load. Reload the page, or ', plain, '.'));
  console.error(err);
}
