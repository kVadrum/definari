// Flash cards: deals cards.json (written by the build from the term files)
// one card at a time. The round's bookkeeping is deck.js, which is tested
// under Node; this file draws the round and takes input — a click or tap
// turns the card, two buttons, the arrow keys or a swipe grade it.
//
// The CSP allows no inline style, so every visual state is a class. The one
// exception is the card's position during a swipe, which is set through the
// CSSOM (element.style), which the policy permits; a style *attribute* would
// be refused, so nothing here ever writes one, including on a copied node.
import { current, deckFor, grade, isDone, knewCount, missed, startRound, undo } from './deck.js';

const $ = (id) => document.getElementById(id);
const el = {
  menu: $('deck'), table: $('table'), slip: $('slip'), front: $('front'), back: $('back'),
  frontTerm: $('front-term'), frontScope: $('front-scope'), frontSection: $('front-section'),
  backTerm: $('back-term'), backScope: $('back-scope'), def: $('back-def'), aka: $('back-aka'),
  note: $('back-note'), link: $('back-link'), summary: $('summary'), line: $('summary-line'),
  actions: $('summary-actions'), count: $('count'), undo: $('undo'), grade: $('grade'),
  again: $('again'), knew: $('knew'), live: $('live'),
};
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const orList = new Intl.ListFormat('en', { type: 'disjunction' });

let all = [];
let sectionName = new Map();
let deckSlug = null;
let round = null;
let turned = false;

// ── loading ─────────────────────────────────────────────────────────────────

async function load() {
  showMessage('Loading the cards…');
  let data;
  try {
    const res = await fetch('./cards.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    data = await res.json();
  } catch {
    showMessage('The cards did not load. Reload the page to try again.', [['Reload the page', () => location.reload()]]);
    return;
  }
  all = data.cards;
  sectionName = new Map(data.sections.map((s) => [s.slug, s.name]));
  fillMenu(data.sections);
  const wanted = new URLSearchParams(location.search).get('deck');
  deckSlug = sectionName.has(wanted) ? wanted : null;
  // An unknown deck falls back to every section, and leaves the URL saying so.
  if (wanted !== null && deckSlug === null) setDeckInUrl(null);
  el.menu.value = deckSlug ?? '';
  el.menu.disabled = false;
  begin(deckFor(all, deckSlug));
}

function fillMenu(sections) {
  const option = (value, text) => Object.assign(document.createElement('option'), { value, textContent: text });
  el.menu.replaceChildren(
    option('', `All sections (${all.length})`),
    ...sections.map((s) => option(s.slug, `${s.name} (${s.count})`)),
  );
}

function setDeckInUrl(slug) {
  const url = new URL(location.href);
  if (slug) url.searchParams.set('deck', slug);
  else url.searchParams.delete('deck');
  history.replaceState(null, '', url);
}

// ── drawing ─────────────────────────────────────────────────────────────────

function begin(cards, { focusCard = false } = {}) {
  round = startRound(cards);
  render({ focusCard });
}

function render({ focusCard = false } = {}) {
  el.undo.hidden = round.grades.length === 0;
  if (isDone(round)) return showSummary();
  const card = current(round);
  const at = round.grades.length;
  const total = round.cards.length;
  fill(card);
  setTurned(false, { instant: true });
  el.slip.hidden = false;
  el.grade.hidden = false;
  el.summary.hidden = true;
  el.count.textContent = `${at + 1} of ${total}`;
  // Edges for the cards still to come after this one: two at most.
  el.table.dataset.stack = String(Math.min(2, total - at - 1));
  if (focusCard) el.front.focus({ preventScroll: true });
}

// A headword steps down a size when it is long, or holds one long word, so it
// sets in two or three lines rather than a column of single words.
function sizeClass(term) {
  const longestWord = Math.max(...term.split(/[\s\-–—]+/).map((w) => w.length));
  if (term.length > 30 || longestWord > 17) return 'is-longest';
  if (term.length > 16 || longestWord > 12) return 'is-long';
  return '';
}

function fill(card) {
  const scope = card.scope ? `(${card.scope})` : '';
  el.frontTerm.textContent = el.backTerm.textContent = card.term;
  el.frontScope.textContent = el.backScope.textContent = scope;
  el.frontTerm.className = `slip__term ${sizeClass(card.term)}`.trim();
  el.frontSection.textContent = sectionName.get(card.section) ?? '';
  el.def.textContent = card.definition;

  el.aka.hidden = card.aliases.length === 0;
  el.aka.replaceChildren();
  if (card.aliases.length) {
    el.aka.append('Also called ');
    for (const part of orList.formatToParts(card.aliases)) {
      el.aka.append(part.type === 'element' ? Object.assign(document.createElement('i'), { textContent: part.value }) : part.value);
    }
    el.aka.append('.');
  }
  el.note.hidden = !card.note;
  el.note.textContent = card.note ?? '';
  el.link.href = `./#${encodeURIComponent(card.slug)}`;
}

// The face that is not showing is inert and hidden from assistive tech, so
// the keyboard and a screen reader only ever meet the face that is up.
function setTurned(value, { instant = false } = {}) {
  turned = value;
  if (instant) el.slip.classList.add('is-instant');
  el.slip.classList.toggle('is-turned', value);
  for (const [face, up] of [[el.front, !value], [el.back, value]]) {
    face.inert = !up;
    face.setAttribute('aria-hidden', String(!up));
  }
  if (instant) {
    void el.slip.offsetWidth; // commit the jump before the transition comes back
    el.slip.classList.remove('is-instant');
  }
}

function turn() {
  if (!round || isDone(round)) return;
  setTurned(!turned);
  (turned ? el.back : el.front).focus({ preventScroll: true });
}

function showSummary() {
  const total = round.cards.length;
  const knew = knewCount(round);
  const again = missed(round);
  const deck = deckFor(all, deckSlug);
  el.count.textContent = '';
  el.table.dataset.stack = '0';
  const line = again.length ? `You knew ${knew} of ${total}.` : total === 1 ? 'You knew it.' : `You knew all ${total}.`;
  const actions = [];
  if (again.length) actions.push([again.length === 1 ? 'Study that one again' : `Study the ${again.length} again`, () => begin(again, { focusCard: true })]);
  // Missing every card of the whole deck makes "start over" the same deal as
  // "study again", so it is offered only when it would deal something else.
  if (again.length < deck.length) {
    const label = again.length ? `Start over with all ${deck.length}` : deck.length === 1 ? 'Start again' : 'Shuffle and start again';
    actions.push([label, () => begin(deck, { focusCard: true })]);
  }
  showMessage(line, actions);
  el.actions.querySelector('button')?.focus({ preventScroll: true });
}

function showMessage(text, actions = []) {
  el.slip.hidden = true;
  el.grade.hidden = true;
  el.summary.hidden = false;
  el.line.textContent = text;
  el.actions.replaceChildren(...actions.map(([label, run]) => {
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
    button.addEventListener('click', run);
    return button;
  }));
}

function announce(text) {
  el.live.textContent = '';
  requestAnimationFrame(() => { el.live.textContent = text; });
}

// ── grading ─────────────────────────────────────────────────────────────────

// The graded card leaves toward its side as a copy drawn over the slip, which
// already shows the next card. Skipped when motion is reduced.
function throwSlip(direction) {
  if (reduceMotion.matches) return;
  const ghost = el.slip.cloneNode(true);
  ghost.removeAttribute('style');
  ghost.removeAttribute('id');
  for (const node of ghost.querySelectorAll('[id]')) node.removeAttribute('id');
  ghost.inert = true;
  ghost.setAttribute('aria-hidden', 'true');
  ghost.classList.remove('is-dragging', 'is-springing');
  ghost.classList.add('is-leaving', direction);
  // A swiped card leaves from where the finger let go of it.
  ghost.style.transform = el.slip.style.transform;
  el.table.append(ghost);
  const remove = () => ghost.remove();
  ghost.addEventListener('animationend', remove, { once: true });
  setTimeout(remove, 1000);
}

function gradeCurrent(g) {
  if (!round || isDone(round)) return;
  const focusOnCard = el.slip.contains(document.activeElement) || document.activeElement === document.body;
  throwSlip(g === 'knew' ? 'to-right' : 'to-left');
  el.slip.style.transform = '';
  round = grade(round, g);
  render({ focusCard: focusOnCard });
  // Focus stayed on a grade button, so the new card is not read out by
  // moving to it; say which card it is instead.
  if (!focusOnCard && !isDone(round)) announce(`${current(round).term}, card ${round.grades.length + 1} of ${round.cards.length}`);
}

function undoLast() {
  if (!round || round.grades.length === 0) return;
  round = undo(round);
  render({ focusCard: true });
}

// ── input ───────────────────────────────────────────────────────────────────

// A swipe ends in a click on some browsers; that click must not also turn the card.
let lastSwipe = -Infinity;

el.front.addEventListener('click', () => {
  if (performance.now() - lastSwipe > 350) turn();
});
el.back.addEventListener('click', (e) => {
  if (e.target.closest('a') || performance.now() - lastSwipe <= 350) return;
  turn();
});
el.again.addEventListener('click', () => gradeCurrent('again'));
el.knew.addEventListener('click', () => gradeCurrent('knew'));
el.undo.addEventListener('click', undoLast);
el.menu.addEventListener('change', () => {
  deckSlug = el.menu.value || null;
  setDeckInUrl(deckSlug);
  begin(deckFor(all, deckSlug));
});

document.addEventListener('keydown', (e) => {
  if (!round || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target.closest?.('select, input, textarea')) return;
  const onControl = e.target.closest?.('button, a');
  switch (e.key) {
    case ' ':
    case 'Enter':
      // A focused button or link answers these keys itself (the card's front is one).
      if (onControl || isDone(round) || e.repeat) return;
      e.preventDefault();
      turn();
      break;
    case 'ArrowRight':
    case 'ArrowLeft':
      if (isDone(round) || e.repeat) return;
      e.preventDefault();
      gradeCurrent(e.key === 'ArrowRight' ? 'knew' : 'again');
      break;
    case 'u':
    case 'U':
      if (!e.repeat) undoLast();
      break;
  }
});

// Swipes, for touch and pen. A mostly vertical move is left to the page to
// scroll (the slip is touch-action: pan-y); a horizontal one drags the card,
// and letting go past the threshold grades it.
let drag = null;

el.slip.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' || !e.isPrimary || !round || isDone(round)) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, active: false };
});
el.slip.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x;
  const dy = e.clientY - drag.y;
  if (!drag.active) {
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
      drag = null;
      return;
    }
    if (Math.abs(dx) < 10) return;
    drag.active = true;
    el.slip.setPointerCapture(e.pointerId);
    el.slip.classList.remove('is-springing');
    el.slip.classList.add('is-dragging');
  }
  drag.dx = dx;
  el.slip.style.transform = `translateX(${dx}px) rotate(${dx / 45}deg)`;
});

function endDrag(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const { active, dx } = drag;
  drag = null;
  if (!active) return;
  lastSwipe = performance.now();
  el.slip.classList.remove('is-dragging');
  const threshold = Math.min(120, el.slip.offsetWidth * 0.28);
  if (e.type === 'pointerup' && Math.abs(dx) >= threshold) {
    gradeCurrent(dx > 0 ? 'knew' : 'again');
    return;
  }
  // Not far enough: the card springs back to the table.
  el.slip.classList.add('is-springing');
  el.slip.style.transform = '';
  el.slip.addEventListener('transitionend', () => el.slip.classList.remove('is-springing'), { once: true });
}
el.slip.addEventListener('pointerup', endDrag);
el.slip.addEventListener('pointercancel', endDrag);

load();
