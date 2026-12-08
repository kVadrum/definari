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
const ui = {
  menu: $('deck'), study: $('study'), table: $('table'), slip: $('slip'), front: $('front'), back: $('back'),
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
  ui.menu.value = deckSlug ?? '';
  ui.menu.disabled = false;
  begin(deckFor(all, deckSlug));
}

function fillMenu(sections) {
  const option = (value, text) => Object.assign(document.createElement('option'), { value, textContent: text });
  ui.menu.replaceChildren(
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

function begin(cards, opts) {
  round = startRound(cards);
  render(opts);
}

function render({ focusCard = false } = {}) {
  ui.undo.hidden = round.grades.length === 0;
  if (isDone(round)) return showSummary();
  const card = current(round);
  const at = round.grades.length;
  const total = round.cards.length;
  fill(card);
  setTurned(false, { instant: true });
  showCard(true);
  ui.count.textContent = `${at + 1} of ${total}`;
  // Edges for the cards still to come after this one: two at most.
  ui.table.dataset.stack = String(Math.min(2, total - at - 1));
  if (focusCard) ui.front.focus({ preventScroll: true });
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
  ui.frontTerm.textContent = ui.backTerm.textContent = card.term;
  ui.frontScope.textContent = ui.backScope.textContent = scope;
  ui.frontTerm.className = `slip__term ${sizeClass(card.term)}`.trim();
  ui.frontSection.textContent = sectionName.get(card.section) ?? '';
  ui.def.textContent = card.definition;

  ui.aka.hidden = card.aliases.length === 0;
  ui.aka.replaceChildren();
  if (card.aliases.length) {
    ui.aka.append('Also called ');
    for (const part of orList.formatToParts(card.aliases)) {
      ui.aka.append(part.type === 'element' ? Object.assign(document.createElement('i'), { textContent: part.value }) : part.value);
    }
    ui.aka.append('.');
  }
  ui.note.hidden = !card.note;
  ui.note.textContent = card.note ?? '';
  ui.link.href = `./term/${card.slug}`;
}

// The face that is not showing is inert and hidden from assistive tech, so
// the keyboard and a screen reader only ever meet the face that is up.
function setTurned(value, { instant = false } = {}) {
  if (instant) ui.slip.classList.add('is-instant');
  ui.slip.classList.toggle('is-turned', value);
  for (const [face, up] of [[ui.front, !value], [ui.back, value]]) {
    face.inert = !up;
    face.setAttribute('aria-hidden', String(!up));
  }
  if (instant) {
    void ui.slip.offsetWidth; // commit the jump before the transition comes back
    ui.slip.classList.remove('is-instant');
  }
}

function turn() {
  if (!round || isDone(round)) return;
  const up = !ui.slip.classList.contains('is-turned');
  setTurned(up);
  (up ? ui.back : ui.front).focus({ preventScroll: true });
}

function showSummary() {
  const total = round.cards.length;
  const knew = knewCount(round);
  const again = missed(round);
  const deck = deckFor(all, deckSlug);
  ui.count.textContent = '';
  ui.table.dataset.stack = '0';
  const line = again.length ? `You knew ${knew} of ${total}.` : total === 1 ? 'You knew it.' : `You knew all ${total}.`;
  const actions = [];
  if (again.length) actions.push([again.length === 1 ? 'Study that one again' : `Study the ${again.length} again`, () => begin(again, { focusCard: true })]);
  // Missing every card of the whole deck makes "start over" the same deal as
  // "study again", so it is offered only when it would deal something else.
  if (again.length < deck.length) {
    // "Start again" would read as this round again, so name the deck whenever
    // it holds more than this round did.
    const whole = again.length || total < deck.length;
    const label = whole ? `Start over with all ${deck.length}` : deck.length === 1 ? 'Start again' : 'Shuffle and start again';
    actions.push([label, () => begin(deck, { focusCard: true })]);
  }
  showMessage(line, actions);
  ui.actions.querySelector('button')?.focus({ preventScroll: true });
}

// The card and its grade buttons, or the message card: never both.
function showCard(on) {
  ui.slip.hidden = ui.grade.hidden = !on;
  ui.summary.hidden = on;
}

function showMessage(text, actions = []) {
  showCard(false);
  ui.line.textContent = text;
  ui.actions.replaceChildren(...actions.map(([label, run]) => {
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
    button.addEventListener('click', run);
    return button;
  }));
}

function announce(text) {
  ui.live.textContent = '';
  requestAnimationFrame(() => { ui.live.textContent = text; });
}

// ── grading ─────────────────────────────────────────────────────────────────

// The graded card leaves toward its side as a copy drawn over the slip, which
// already shows the next card. Skipped when motion is reduced.
function throwSlip(direction) {
  if (reduceMotion.matches) return;
  const ghost = ui.slip.cloneNode(true);
  ghost.removeAttribute('style');
  ghost.removeAttribute('id');
  for (const node of ghost.querySelectorAll('[id]')) node.removeAttribute('id');
  ghost.inert = true;
  ghost.setAttribute('aria-hidden', 'true');
  ghost.classList.remove('is-dragging', 'is-springing');
  ghost.classList.add('is-leaving', direction);
  // A swiped card leaves from where the finger let go of it.
  ghost.style.transform = ui.slip.style.transform;
  ui.table.append(ghost);
  const remove = () => ghost.remove();
  ghost.addEventListener('animationend', remove, { once: true });
  setTimeout(remove, 1000);
}

function gradeCurrent(g) {
  if (!round || isDone(round)) return;
  // Focus stays on a grade button that was pressed; from anywhere outside the
  // study (the page, a header link, the deck menu) it moves to the new card,
  // where U can undo the grade.
  const fromOutside = !ui.study.contains(document.activeElement);
  const focusOnCard = fromOutside || ui.slip.contains(document.activeElement);
  throwSlip(g === 'knew' ? 'to-right' : 'to-left');
  ui.slip.style.transform = '';
  round = grade(round, g);
  render({ focusCard: focusOnCard });
  if (isDone(round)) revealResult();
  // Focus stayed on a grade button, so the new card is not read out by
  // moving to it; say which card it is instead.
  if (!focusOnCard && !isDone(round)) announce(`${current(round).term}, card ${ui.count.textContent}`);
}

// The result takes the place of the card and its grade buttons, so after the
// last grade it can sit above or below the screen whichever way the grade was
// made: a click low on a short screen (the result is shorter than what it
// replaced), or a key pressed in the header or footer. It comes into view as
// fully as the screen allows, taking the first of these spans that fits: the
// whole result with a margin; the whole result; its line and the focused
// button (the first, which sits above the other when they wrap); that button.
// The margin is only a preference, so the first span alone has it. What every
// span keeps is room for the focused button's ring (styles.css :focus-visible,
// a 2px outline 3px out), which in one row is also the result's bottom.
// One scroll, never a scroll per part, since a smooth scroll that a second
// one starts is cut short.
function revealResult() {
  const margin = 16;
  const ring = 5;
  const room = document.documentElement.clientHeight;
  const line = ui.line.getBoundingClientRect().top;
  const focused = ui.actions.querySelector('button').getBoundingClientRect();
  const whole = Math.max(ui.actions.getBoundingClientRect().bottom, focused.bottom + ring);
  const spans = [[line - margin, whole + margin], [line, whole], [line, focused.bottom + ring], [focused.top - ring, focused.bottom + ring]];
  const [top, bottom] = spans.find(([t, b]) => b - t <= room) ?? spans.at(-1);
  const by = bottom - top > room || bottom > room ? bottom - room : Math.min(top, 0);
  if (by) scrollBy({ top: by });
}

function undoLast() {
  if (!round || round.grades.length === 0) return;
  round = undo(round);
  render({ focusCard: true });
}

// ── input ───────────────────────────────────────────────────────────────────

// A click anywhere on the card turns it, except on the back's link. A swipe
// can end in a click (with pointer capture it lands on the slip itself), and
// that click must not also turn the card; the next press clears the flag.
// A click from the keyboard (detail 0) comes after no press at all, so the
// flag never applies to it: Space and Enter on the front must keep working.
let swiped = false;

ui.slip.addEventListener('click', (e) => {
  if ((swiped && e.detail !== 0) || e.target.closest('a')) return;
  turn();
});
ui.again.addEventListener('click', () => gradeCurrent('again'));
ui.knew.addEventListener('click', () => gradeCurrent('knew'));
ui.undo.addEventListener('click', undoLast);
ui.menu.addEventListener('change', () => {
  deckSlug = ui.menu.value || null;
  setDeckInUrl(deckSlug);
  begin(deckFor(all, deckSlug));
});

document.addEventListener('keydown', (e) => {
  if (!round || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  // The deck menu keeps its keys except ← and → during a round, which the
  // page offers for grading: in a closed menu on Windows and Linux they would
  // switch the deck and throw the round away.
  const inMenu = e.target === ui.menu;
  if (inMenu ? e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' : e.target.closest?.('select, input, textarea')) return;
  const onControl = e.target.closest?.('button, a');
  switch (e.key) {
    case ' ':
    case 'Enter':
      // A held Enter repeats, and each repeat presses a focused button again:
      // on a grade button, which keeps focus, that grades every card dealt
      // under it, unseen. So a repeat presses nothing. Nor may it scroll: the
      // first Space turns the card and focuses its face, which is no control,
      // and there each repeated Space would page the card off the screen.
      if (e.repeat) {
        if (onControl || !isDone(round)) e.preventDefault();
        return;
      }
      // A focused button or link answers these keys itself (the card's front is one).
      if (onControl || isDone(round)) return;
      e.preventDefault();
      turn();
      break;
    case 'ArrowRight':
    case 'ArrowLeft':
      // With the round over there is nothing to grade, and a focused menu
      // gets its arrows back. A held key is still taken, so its repeats
      // cannot reach the menu and switch the deck mid-round.
      if (isDone(round)) return;
      e.preventDefault();
      if (e.repeat) return;
      gradeCurrent(e.key === 'ArrowRight' ? 'knew' : 'again');
      // Focus moves without scrolling, which suits a reader at the card. A key
      // pressed outside the study (a footer link, on a short screen) may leave
      // the new card out of view. Only a key can come from outside: a click or
      // a swipe starts at the card. The round's result brings itself into view.
      // A card taller than the screen (with its 16px scroll margins) shows its
      // top, where the headword is; 'nearest' would show the end nearer the key.
      if (!isDone(round) && !ui.study.contains(e.target)) {
        const tall = ui.front.getBoundingClientRect().height + 32 > document.documentElement.clientHeight;
        ui.front.scrollIntoView({ block: tall ? 'start' : 'nearest' });
      }
      break;
    case 'u':
    case 'U':
      // A letter key acts only where the study is (WCAG 2.1.4), so a U from
      // speech input or a stray key on the header or footer undoes nothing.
      if (!e.repeat && ui.study.contains(e.target)) undoLast();
      break;
  }
});

// Swipes, for touch and pen. A mostly vertical move is left to the page to
// scroll (the slip is touch-action: pan-y); a horizontal one drags the card,
// and letting go past the threshold grades it.
let drag = null;

ui.slip.addEventListener('pointerdown', (e) => {
  swiped = false;
  if (e.pointerType === 'mouse' || !e.isPrimary || !round || isDone(round)) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, active: false };
});
ui.slip.addEventListener('pointermove', (e) => {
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
    ui.slip.setPointerCapture(e.pointerId);
    ui.slip.classList.remove('is-springing');
    ui.slip.classList.add('is-dragging');
  }
  drag.dx = dx;
  ui.slip.style.transform = `translateX(${dx}px) rotate(${dx / 45}deg)`;
});

function endDrag(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const { active, dx } = drag;
  drag = null;
  if (!active) return;
  swiped = true;
  ui.slip.classList.remove('is-dragging');
  const threshold = Math.min(120, ui.slip.offsetWidth * 0.28);
  if (e.type === 'pointerup' && Math.abs(dx) >= threshold) {
    gradeCurrent(dx > 0 ? 'knew' : 'again');
    return;
  }
  // Not far enough: the card springs back to the table.
  ui.slip.classList.add('is-springing');
  ui.slip.style.transform = '';
}
ui.slip.addEventListener('transitionend', (e) => {
  if (e.target === ui.slip) ui.slip.classList.remove('is-springing');
});
ui.slip.addEventListener('pointerup', endDrag);
ui.slip.addEventListener('pointercancel', endDrag);

load();
