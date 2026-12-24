// Definari — vanilla, no framework or bundler. Fetches terms.json, filters live.
//
// Rendering stays on DOM APIs rather than innerHTML: the definitions are
// prose from hand- and machine-edited term files, and a glossary that grows
// by editing text should never be one stray character away from injecting markup.

// The version the colophon shows. scripts/build.mjs replaces the placeholder
// with package.json's version, and refuses to build if the line is missing.
const VERSION = '__VERSION__';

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
// The chips are one row that scrolls sideways, so short names keep more of
// them in view at once.
const shortLabel = (c) => c.replace(/[—–,(&].*$/, '').trim();

// Section ids only. Entry ids are the slugs the build puts in terms.json, which
// are also the term files' names, so a link to an entry names its file.
const slugify = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

// The rail links at these ids, so the section and its link must build them
// the same way — a mismatch fails silently, as a link that scrolls nowhere.
// Entry rows take their slug as their id (entryNode), so checkStore in
// scripts/terms.mjs keeps slugs and old entry links out of this `section-`
// range and off the ids in index.html; a change to either id scheme changes
// that check with it. The id follows the section's NAME, so renaming a section
// changes it: data/section-ids-served.txt lists every id ever served, and
// terms.test.mjs fails until the old one is in the section's `formerly`.
const sectionId = (c) => `section-${slugify(c)}`;

// Text goes in through append(), which makes Text nodes: the same guarantee as
// textContent, so nothing passed here is ever parsed as markup.
const el = (tag, className, ...kids) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...kids);
  return node;
};

// The headword as printed: the term, then its other names, as the glossary has
// always set them ("retrieval-augmented generation (RAG)").
const headword = (t) => (t.aliases.length ? `${t.term} (${t.aliases.join(', ')})` : t.term);

// `q` is the query already lowercased, once per render rather than per term.
const matches = (t, q) => {
  if (activeCat !== 'All' && t.category !== activeCat) return false;
  if (!q) return true;
  return norm(headword(t)).includes(q) || norm(t.definition).includes(q) || norm(t.scope).includes(q);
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
  row.id = t.slug;
  row.style.setProperty('--i', Math.min(i, 24));

  // The headword opens the term's own page; the # beside it stays the link to
  // this row of the list.
  const word = el('a', 'headword', highlight(headword(t), q));
  word.href = `./term/${t.slug}`;
  const dt = el('dt', '', word);
  if (t.scope) dt.append(el('span', 'scope', t.scope));

  const anchor = el('a', 'anchor', '#');
  anchor.href = `#${t.slug}`;
  anchor.setAttribute('aria-label', `Link to “${t.term}”`);
  dt.append(anchor);

  row.append(dt, el('dd', '', highlight(t.definition, q)));
  return row;
}

// Every change to the search or the category redraws the list, so an unchanged
// count means the reader has left the filter alone (flashTarget).
let draws = 0;

function render() {
  draws++;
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

    // The heading opens the section's own page, as a headword opens its term's.
    const name = el('a', 'group__name', cat);
    name.href = `./section/${list[0].section}`;
    const head = el(
      'h2',
      'group__head',
      el('span', 'group__n', numeral(ci)),
      name,
      el('span', 'group__count', String(list.length))
    );
    const dl = el('dl');
    for (const t of list) dl.append(entryNode(t, n++, q));

    const sec = el('section', 'group', head, dl);
    sec.id = sectionId(cat);
    sec.dataset.cat = cat;
    sec.dataset.section = list[0].section;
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
      // The spot Escape would restore belongs to a list this click just replaced.
      readingAt = null;
      for (const b of catsEl.children) b.setAttribute('aria-pressed', String(b === btn));
      render();
      startMatchesUnderBar();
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
      // When the rail scrolls inside itself, keep the reader's section in view.
      // Set directly rather than with scrollIntoView, which would also move the
      // page, and interrupt a smooth scroll already under way.
      const on = railEl.querySelector('.is-active');
      if (on && railEl.scrollHeight > railEl.clientHeight) {
        // Clear of the faded edges, which take 1.25rem at each end.
        const edge = 40;
        const top = on.offsetTop, bottom = top + on.offsetHeight;
        if (top < railEl.scrollTop + edge || bottom > railEl.scrollTop + railEl.clientHeight - edge) {
          railEl.scrollTop = top - (railEl.clientHeight - on.offsetHeight) / 2;
        }
      }
    },
    { rootMargin: '-144px 0px -70% 0px' }
  );
  for (const sec of results.querySelectorAll('.group')) observer.observe(sec);
}

function clearFilter() {
  activeCat = 'All';
  searchEl.value = '';
  readingAt = null;
  for (const b of catsEl.children) b.setAttribute('aria-pressed', String(b.title === activeCat));
  render();
}

// Links shared before entries had slugs used ids built from the headword as it
// was then ("#artificial-intelligence-ai"), and sections had other names before
// Release B ("#section-large-language-models"). legacy-anchors.json maps an old
// entry id to the entry's slug, or to "section-" and a section's slug when the
// entry was retired into that section, and an old section id ("section-…") to
// the section's slug; it is fetched only when a hash misses.
let legacyAnchors = null;
const legacySlug = async (id) => {
  legacyAnchors ??= fetch('./legacy-anchors.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  return Object.hasOwn(await legacyAnchors, id) ? (await legacyAnchors)[id] : null;
};

// Only term entries get the centre-and-flash treatment. Section ids are in the
// same namespace and the rail links at them — those want the browser's own
// fragment scroll, which honours their scroll-margin-top and parks the heading just
// below the sticky bar. Centring them instead fought that landing. The browser
// cannot do it on first load, when no section exists yet, nor for an old id or a
// filtered-out section it cannot find, so in those cases a section is scrolled to that same place.
// There this function stands in for the browser's fragment navigation, which also
// moves the keyboard's starting point to the target, so it does that half too.
async function flashTarget({ instant = false } = {}) {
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
  // What held focus as this navigation began; on first load, the page itself.
  // If the reader moves focus while the page loads or an old id is looked up
  // (typing in the search box, say), the landing leaves focus where they put it.
  let focusWas = instant ? document.body : document.activeElement;
  const drawsWas = draws;
  let target = document.getElementById(id);
  let standIn = instant;
  if (!target) {
    const inGlossary = (key) => terms.some((t) => t.slug === key || sectionId(t.category) === key);
    const slug = inGlossary(id) ? null : await legacySlug(id);
    // The lookup can take a round trip; if the visitor went elsewhere meanwhile,
    // their newer address wins and this late answer is dropped.
    if (location.hash.slice(1) !== raw) return;
    const section = id.startsWith('section-') ? slug : slug?.match(/^section-(.+)$/)?.[1];
    const to = slug ?? id;
    const find = () => (section ? results.querySelector(`.group[data-section="${section}"]`) : document.getElementById(to));
    target = find();
    // In the glossary but not on the page: the search or the category hides it.
    // The reader followed this link with the filter already on, so the link wins.
    // A filter set since then wins instead, as does any filter on first load, since
    // the link came before it.
    if (!target && !instant && draws === drawsWas && (section ? terms.some((t) => t.section === section) : inGlossary(to))) {
      clearFilter();
      target = find();
      // A row that held focus was just redrawn, which leaves focus on the page.
      if (!focusWas.isConnected) focusWas = document.body;
    }
    // Rewrite the address, so a copied link from here on is the current one.
    if (target) history.replaceState(null, '', `#${target.id}`);
    standIn = true;
  }
  if (target?.classList.contains('group')) {
    if (standIn) {
      target.scrollIntoView({ block: 'start', behavior: instant ? 'instant' : 'auto' });
      startKeysAt(target.querySelector('.group__head'), focusWas);
    }
    return;
  }
  if (!target?.classList.contains('entry')) return;
  for (const p of results.querySelectorAll('.is-target')) p.classList.remove('is-target');
  target.classList.add('is-target');
  // 'auto' follows the stylesheet: smooth, unless the reader asked for reduced motion.
  target.scrollIntoView({ block: 'center', behavior: instant ? 'instant' : 'auto' });
  if (standIn) startKeysAt(target, focusWas);
}

// Focusing is the one way a script can move the starting point. A section's
// heading or an entry is not otherwise focusable, so it is made focusable for
// that one focus. A section starts at its heading rather than the section
// itself: a focused container can set a screen reader reading all of it, and
// the heading is the section's first child, so Tab and Shift+Tab go on from the
// same place.
function startKeysAt(el, focusWas) {
  if (document.activeElement !== focusWas) return;
  el.tabIndex = -1;
  el.addEventListener('blur', () => el.removeAttribute('tabindex'), { once: true });
  el.focus({ preventScroll: true });
}

// Filtering shortens the page, and the browser keeps the old offset, pinned to
// the new bottom: the reader lands at the end of the matches, with the first
// ones out of sight above. Start the matches just under the bar instead. Only
// ever upward, so a reader still at the top of the page is not moved.
const controlsEl = document.querySelector('.controls');
function startMatchesUnderBar() {
  const gap = results.getBoundingClientRect().top - controlsEl.getBoundingClientRect().bottom;
  if (gap < 0) scrollBy({ top: gap, behavior: 'instant' });
}

// Where the reader was before the first keystroke, so Escape can put them back.
let readingAt = null;

searchEl.addEventListener('input', () => {
  // An emptied field ends the search however it was emptied, as Escape does, so
  // a spot remembered for an abandoned search is never restored by a later one.
  if (searchEl.value === '') {
    render();
    if (readingAt !== null) scrollTo({ top: readingAt, behavior: 'instant' });
    readingAt = null;
    return;
  }
  if (readingAt === null) readingAt = scrollY;
  render();
  startMatchesUnderBar();
});

// Enter in a single-input form would otherwise submit and reload the page,
// throwing away the filter. Bound here rather than as an inline onsubmit so the
// page carries no inline handlers and stays servable under a strict CSP.
document.getElementById('find').addEventListener('submit', (e) => e.preventDefault());

// `/` is a single-character shortcut that works anywhere on the page, which
// WCAG 2.1.4 asks to be switchable or limited to a focused part of the page.
// It stays page-wide on purpose: it moves focus to the search box and selects
// what is in it, changing nothing else; Esc clears the box and puts the page
// back where it was; and it is the key readers of a search-led site reach for. The flash cards' U, which changes
// the round, is limited to the cards.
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
    if (readingAt !== null) scrollTo({ top: readingAt, behavior: 'instant' });
    readingAt = null;
  }
});

// The browser pages by the whole window, so with the sticky bar over its top
// each PageDown or Space slid a strip of text under the bar unread. Page by the
// part below the bar instead, seven eighths of it, the share Chromium pages a
// plain window by, so a few lines of the last page stay in view. A single-line
// field has no use for PageUp or PageDown and hands them to the page, so those
// are paged from the search box too; Space there types a space. Keys meant for
// a button or an inner scroller (the rail) are left alone.
function scrollsItself(el) {
  for (; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    const { overflowY } = getComputedStyle(el);
    if ((overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight) return true;
  }
  return false;
}
// A press steps from where the last one was headed, as the browser's own paging
// does. Measured from where a smooth scroll is mid-animation, two presses 60 ms
// apart moved one page, and PageDown then PageUp ended above the start. The
// target lapses when a scroll ends or arrives, or when the reader takes over
// with the wheel, touch, a pointer or another key.
let pagingTo = null;
const dropTarget = () => { pagingTo = null; };
for (const type of ['scrollend', 'wheel', 'touchstart', 'pointerdown']) addEventListener(type, dropTarget, { passive: true });
addEventListener('scroll', () => { if (pagingTo !== null && Math.abs(scrollY - pagingTo) < 1) dropTarget(); }, { passive: true });
addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  const space = e.key === ' ';
  if (!space && e.key !== 'PageDown' && e.key !== 'PageUp') return dropTarget();
  const t = e.target;
  if (t.closest?.('textarea, select, [contenteditable]')) return;
  if (space && t.closest?.('input, button, summary, [role="button"]')) return;
  if (scrollsItself(t)) return;
  e.preventDefault();
  const root = document.documentElement;
  const step = Math.max((root.clientHeight - controlsEl.offsetHeight) * 0.875, 40);
  const down = space ? !e.shiftKey : e.key === 'PageDown';
  pagingTo = Math.min(Math.max((pagingTo ?? scrollY) + (down ? step : -step), 0), root.scrollHeight - root.clientHeight);
  // 'auto' takes the page's scroll-behavior, smooth unless the reader asked for
  // reduced motion; a held key jumps, since smooth steps would pile up.
  scrollTo({ top: pagingTo, behavior: e.repeat ? 'instant' : 'auto' });
});

addEventListener('hashchange', () => flashTarget());

// Filled before the fetch, so the colophon names the release even when the
// glossary fails to load. The span stays hidden without JS rather than show a
// bare "· v".
document.getElementById('version').textContent = VERSION;
document.getElementById('edition').hidden = false;

try {
  const res = await fetch('./terms.json');
  if (!res.ok) throw new Error(`terms.json: ${res.status}`);
  terms = await res.json();

  categories = [...new Set(terms.map((t) => t.category))];
  renderCats();
  renderRail();
  render();
  flashTarget({ instant: true });
  firstPaint = false;
} catch (err) {
  // A visitor cannot fix a failed fetch, but the whole glossary is also one
  // static text file — point there rather than at a dead end.
  const plain = el('a', '', 'read it as plain text');
  plain.href = './llms.txt';
  results.replaceChildren(el('p', 'empty', 'The glossary didn’t load. Reload the page, or ', plain, '.'));
  console.error(err);
}
