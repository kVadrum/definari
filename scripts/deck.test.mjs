// The flash cards' round logic (site/deck.js). The page itself is checked in a
// browser; what is pinned here is the bookkeeping a reader cannot see go wrong:
// which cards come back, and what undo restores.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { current, deckFor, grade, isDone, knewCount, missed, shuffle, startRound, undo } from '../site/deck.js';

const cards = ['a', 'b', 'c', 'd', 'e'].map((slug, i) => ({ slug, section: i < 3 ? 'one' : 'two' }));
const slugs = (list) => list.map((c) => c.slug);
// A fixed sequence instead of Math.random, so a dealt order can be asserted.
const seq = (...values) => { let i = 0; return () => values[i++ % values.length]; };
const play = (round, grades) => grades.reduce(grade, round);

test('a shuffle deals every card once and leaves its input alone', () => {
  const input = [...cards];
  const out = shuffle(input, seq(0.9, 0.1, 0.5, 0.3));
  assert.deepEqual(slugs(out).sort(), slugs(cards));
  assert.deepEqual(input, cards);
  assert.notDeepEqual(slugs(out), slugs(cards), 'this sequence should move something');
});

test('a section deck holds exactly that section\'s cards, and no section means all', () => {
  assert.deepEqual(slugs(deckFor(cards, 'two')), ['d', 'e']);
  assert.deepEqual(slugs(deckFor(cards, null)), slugs(cards));
  assert.deepEqual(deckFor(cards, 'none'), []);
});

test('grading every card ends the round, and a finished round takes no more grades', () => {
  let round = startRound(cards, seq(0));
  for (let i = 0; i < cards.length; i++) {
    assert.ok(!isDone(round));
    assert.ok(current(round));
    round = grade(round, i % 2 ? 'again' : 'knew');
  }
  assert.ok(isDone(round));
  assert.equal(current(round), null);
  assert.equal(grade(round, 'knew'), round);
  assert.equal(knewCount(round), 3);
});

test('the next round holds exactly the cards marked "Study again"', () => {
  const round = play(startRound(cards, seq(0.99)), ['again', 'knew', 'knew', 'again', 'again']);
  const [first, , , fourth, fifth] = round.cards;
  assert.deepEqual(missed(round), [first, fourth, fifth]);
  const next = startRound(missed(round), seq(0.2));
  assert.deepEqual(slugs(next.cards).sort(), slugs([first, fourth, fifth]).sort());
  assert.deepEqual(next.grades, []);
});

test('a card not yet graded is not counted as missed', () => {
  const half = play(startRound(cards, seq(0.3)), ['knew', 'again']);
  assert.deepEqual(missed(half), [half.cards[1]]);
  assert.equal(knewCount(half), 1);
});

test('undo brings back the last card and clears its grade, the last card of a round included', () => {
  const round = startRound(cards, seq(0.4));
  const four = play(round, ['knew', 'again', 'knew', 'knew']);
  const last = current(four);
  const finished = grade(four, 'again');
  assert.ok(isDone(finished));
  const undone = undo(finished);
  assert.ok(!isDone(undone));
  assert.equal(current(undone), last);
  assert.deepEqual(undone.grades, four.grades);
  assert.deepEqual(missed(undone), missed(four));
  assert.equal(undo(startRound(cards)).grades.length, 0, 'undo on a fresh round does nothing');
});

test('an unknown grade is refused', () => {
  assert.throws(() => grade(startRound(cards), 'maybe'), /unknown grade/);
});
