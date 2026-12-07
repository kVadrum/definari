// A round of flash cards, as plain data: the cards in the order they are dealt
// and one grade per card dealt so far. The position is the number of grades,
// so undo is a pop and there is no index to fall out of step with them.
// No DOM here; scripts/deck.test.mjs tests it under Node.

export const GRADES = ['knew', 'again'];

// Fisher–Yates on a copy. `random` is injectable so a test can deal a known order.
export function shuffle(items, random = Math.random) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// One section's cards, or every card when no section is named.
export const deckFor = (cards, section) => (section ? cards.filter((c) => c.section === section) : [...cards]);

export const startRound = (cards, random) => ({ cards: shuffle(cards, random), grades: [] });

export const isDone = (round) => round.grades.length === round.cards.length;

export const current = (round) => (isDone(round) ? null : round.cards[round.grades.length]);

export function grade(round, g) {
  if (!GRADES.includes(g)) throw new Error(`unknown grade ${JSON.stringify(g)}`);
  return isDone(round) ? round : { ...round, grades: [...round.grades, g] };
}

// Brings back the last card graded, the last card of the round included.
export const undo = (round) => (round.grades.length ? { ...round, grades: round.grades.slice(0, -1) } : round);

// The cards marked "Study again", in the order they were dealt.
export const missed = (round) => round.cards.filter((_, i) => round.grades[i] === 'again');

export const knewCount = (round) => round.grades.filter((g) => g === 'knew').length;
