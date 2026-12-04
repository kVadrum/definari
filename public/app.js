// Definari — vanilla, no build. Fetches terms.json, filters live.
//
// Rendering stays on DOM APIs rather than innerHTML: the definitions are
// prose from a markdown file, and a glossary that grows by editing text
// should never be one stray character away from injecting markup.

const results = document.getElementById('entries');
const searchEl = document.getElementById('search');
const catsEl = document.getElementById('cats');
const railEl = document.getElementById('rail');
const countEl = document.getElementById('count');

let terms = [];
let categories = [];
let activeCat = 'All';
let query = '';
let firstPaint = true;
let observer = null;

const norm = (s) => (s || '').toLowerCase();
const numeral = (i) => String(i + 1).padStart(2, '0');

// Chips need to stay on one line; the rail carries the full section names.
const shortLabel = (c) => c.replace(/[—–,(].*$/, '').trim();

const slugify = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const matches = (t) => {
  if (activeCat !== 'All' && t.category !== activeCat) return false;
  if (!query) return true;
  const q = norm(query);
  return norm(t.term).includes(q) || norm(t.definition).includes(q) || norm(t.scope).includes(q);
};

// Wraps every occurrence of the query in <mark>, building real text nodes so
// the definition text is never parsed as HTML.
function highlight(text, q) {
  const frag = document.createDocumentFragment();
  if (!q) {
    frag.append(text);
    return frag;
  }
  const hay = norm(text);
  const needle = norm(q);
  let from = 0;
  for (;;) {
    const at = hay.indexOf(needle, from);
    if (at === -1) break;
    if (at > from) frag.append(text.slice(from, at));
    const m = document.createElement('mark');
    m.textContent = text.slice(at, at + needle.length);
    frag.append(m);
    from = at + needle.length;
  }
  if (from < text.length) frag.append(text.slice(from));
  return frag;
}

function entryNode(t, i) {
  const row = document.createElement('div');
  row.className = 'entry';
  row.id = t.id;
  row.style.setProperty('--i', Math.min(i, 24));

  const dt = document.createElement('dt');
  const head = document.createElement('span');
  head.className = 'headword';
  head.append(highlight(t.term, query));
  dt.append(head);

  if (t.scope) {
    const b = document.createElement('span');
    b.className = 'scope';
    b.textContent = t.scope;
    dt.append(b);
  }

  const anchor = document.createElement('a');
  anchor.className = 'anchor';
  anchor.href = `#${t.id}`;
  anchor.textContent = '#';
  anchor.setAttribute('aria-label', `Link to “${t.term}”`);
  dt.append(anchor);

  const dd = document.createElement('dd');
  dd.append(highlight(t.definition, query));

  row.append(dt, dd);
  return row;
}

function render() {
  const visible = terms.filter(matches);

  countEl.textContent =
    visible.length === terms.length
      ? `${terms.length} entries · ${categories.length} categories`
      : `${visible.length} of ${terms.length} entries`;

  results.replaceChildren();
  results.classList.toggle('is-first-paint', firstPaint);

  if (!visible.length) {
    const p = document.createElement('p');
    p.className = 'empty';
    p.textContent = 'No entry matches that. Try a broader word, or clear the filter.';
    results.append(p);
    updateRail(new Set());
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

    const sec = document.createElement('section');
    sec.className = 'group';
    sec.id = `section-${slugify(cat)}`;
    sec.dataset.cat = cat;

    const h = document.createElement('h2');
    h.className = 'group__head';
    const num = document.createElement('span');
    num.className = 'group__n';
    num.textContent = numeral(ci);
    const name = document.createElement('span');
    name.textContent = cat;
    const cnt = document.createElement('span');
    cnt.className = 'group__count';
    cnt.textContent = `${list.length}`;
    h.append(num, name, cnt);

    const dl = document.createElement('dl');
    for (const t of list) dl.append(entryNode(t, n++));

    sec.append(h, dl);
    results.append(sec);
  }

  updateRail(new Set(groups.keys()));
  observeSections();
}

function renderCats() {
  catsEl.replaceChildren();
  const counts = new Map();
  for (const t of terms) counts.set(t.category, (counts.get(t.category) || 0) + 1);

  for (const c of ['All', ...categories]) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.setAttribute('aria-pressed', String(c === activeCat));
    btn.title = c;
    btn.append(c === 'All' ? 'All' : shortLabel(c));

    const n = document.createElement('span');
    n.className = 'chip__n';
    n.textContent = c === 'All' ? terms.length : counts.get(c);
    btn.append(n);

    btn.addEventListener('click', () => {
      activeCat = c;
      renderCats();
      render();
      results.classList.remove('is-refiltering');
      void results.offsetWidth; // restart the fade
      results.classList.add('is-refiltering');
    });
    catsEl.append(btn);
  }
}

function renderRail() {
  railEl.replaceChildren();
  for (const [i, c] of categories.entries()) {
    const a = document.createElement('a');
    a.className = 'rail__item';
    a.href = `#section-${slugify(c)}`;
    a.dataset.cat = c;

    const n = document.createElement('span');
    n.className = 'rail__n';
    n.textContent = numeral(i);

    const name = document.createElement('span');
    name.className = 'rail__name';
    name.textContent = c;

    a.append(n, name);
    railEl.append(a);
  }
}

// Sections come and go as the list is filtered; dim the ones with nothing in
// them so the rail always describes what is actually on screen. pointer-events
// alone only stops the mouse — an anchor keeps its place in the tab order, so
// the keyboard has to be taken out of the link explicitly too.
function updateRail(present) {
  for (const a of railEl.children) {
    const has = present.has(a.dataset.cat);
    a.style.opacity = has ? '' : '0.32';
    a.style.pointerEvents = has ? '' : 'none';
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
  const el = document.getElementById(id);
  if (!el?.classList.contains('entry')) return;
  for (const p of results.querySelectorAll('.is-target')) p.classList.remove('is-target');
  el.classList.add('is-target');
  el.scrollIntoView({ block: 'center', behavior: firstPaint ? 'auto' : 'smooth' });
}

searchEl.addEventListener('input', (e) => {
  query = e.target.value;
  render();
});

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
    query = '';
    render();
    searchEl.blur();
  }
});

addEventListener('hashchange', flashTarget);

try {
  const res = await fetch('./terms.json');
  if (!res.ok) throw new Error(`terms.json: ${res.status}`);
  terms = await res.json();

  const used = new Set();
  for (const t of terms) {
    let id = slugify(t.term) || 'term';
    while (used.has(id)) id += '-2';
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
  const p = document.createElement('p');
  p.className = 'empty';
  p.append('Couldn’t load terms.json — run ');
  const code = document.createElement('code');
  code.textContent = 'npm run build';
  p.append(code, ' to generate it from the glossary.');
  results.replaceChildren(p);
  console.error(err);
}
