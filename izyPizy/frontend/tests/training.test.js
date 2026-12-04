import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  MODES,
  computeMaxBookDigits,
  clampGroup,
  shuffle,
  expectedBlock,
  checkBlockAnswer,
  isValidPositionAnswer,
  drawRandomGroup,
  nextRandomGroup,
  drawEvenStart,
  drawStart,
  buildFlashcardDeck,
  loadJSON,
  saveJSON,
  formatTime,
  shouldCacheResource,
} from '../src/lib/training.js';

// 100 known digits of pi (10 groups of 10), group 1 = chars 10..19
const PI =
  '3141592653' + '5897932384' + '6264338327' + '9502884197' +
  '1693993751' + '0582097494' + '4592307816' + '4062862089' +
  '9862803482' + '5342117067';

test('MODES exposes the 4 training modes in order', () => {
  assert.deepEqual(MODES.map((m) => m.id), ['digit', 'block', 'position', 'flashcards']);
  for (const m of MODES) assert.ok(m.label.length > 0);
});

test('computeMaxBookDigits returns 0 for an empty book', () => {
  assert.equal(computeMaxBookDigits([]), 0);
  assert.equal(computeMaxBookDigits(undefined), 0);
});

test('computeMaxBookDigits covers (max position + 1) groups of 10 digits', () => {
  assert.equal(computeMaxBookDigits([{ position: 0 }, { position: 4 }]), 50);
  assert.equal(computeMaxBookDigits([{ position: 2 }]), 30);
});

test('clampGroup clamps into [0, maxGroup-1] and returns 0 when there is no group', () => {
  assert.equal(clampGroup(7, 5), 4);
  assert.equal(clampGroup(-1, 5), 0);
  assert.equal(clampGroup(2, 5), 2);
  assert.equal(clampGroup(3, 0), 0);
});

test('expectedBlock slices 10 digits starting at any digit index', () => {
  assert.equal(expectedBlock(PI, 0), '3141592653');
  assert.equal(expectedBlock(PI, 10), '5897932384');
  assert.equal(expectedBlock(PI, 54), PI.slice(54, 64));
  assert.equal(expectedBlock(PI, 90), '5342117067');
  assert.equal(expectedBlock(PI, 94), PI.slice(94, 100));
});

test('checkBlockAnswer is a strict equality against the expected block', () => {
  assert.equal(checkBlockAnswer(PI, 10, '5897932384'), true);
  assert.equal(checkBlockAnswer(PI, 10, '5897932385'), false);
  assert.equal(checkBlockAnswer(PI, 10, '589793238'), false);
  assert.equal(checkBlockAnswer(PI, 54, PI.slice(54, 64)), true);
});

test('isValidPositionAnswer accepts the true offset inside the learned range', () => {
  assert.equal(isValidPositionAnswer(PI, 100, '5897932384', 10), true);
});

test('isValidPositionAnswer accepts any occurrence of the block inside the learned range', () => {
  const repeated = '1234567890'.repeat(3); // 30 digits, block occurs at 0, 10, 20
  assert.equal(isValidPositionAnswer(repeated, 30, '1234567890', 0), true);
  assert.equal(isValidPositionAnswer(repeated, 30, '1234567890', 10), true);
  assert.equal(isValidPositionAnswer(repeated, 30, '1234567890', 20), true);
});

test('isValidPositionAnswer rejects answers that would read past the learned range', () => {
  const repeated = '1234567890'.repeat(3);
  assert.equal(isValidPositionAnswer(repeated, 30, '1234567890', 21), false);
  assert.equal(isValidPositionAnswer(PI, 100, '5897932384', 91), false);
});

test('isValidPositionAnswer rejects wrong blocks and negative answers', () => {
  assert.equal(isValidPositionAnswer(PI, 100, '5897932384', 90), false);
  assert.equal(isValidPositionAnswer(PI, 100, '5897932384', -1), false);
  assert.equal(isValidPositionAnswer(PI, 100, '0000000000', 10), false);
});

test('drawRandomGroup stays inside [0, maxGroup-1]', () => {
  assert.equal(drawRandomGroup(5, () => 0), 0);
  assert.equal(drawRandomGroup(5, () => 0.999), 4);
  assert.equal(drawRandomGroup(0, () => 0.5), 0);
});

test('nextRandomGroup never repeats the current group', () => {
  // rng pins the raw draw to the current group; the result must still move away
  for (let current = 0; current < 4; current++) {
    const next = nextRandomGroup(4, current, () => current / 4);
    assert.notEqual(next, current);
    assert.ok(next >= 0 && next < 4);
  }
  assert.equal(nextRandomGroup(1, 0, () => 0.9), 0);
  assert.equal(nextRandomGroup(0, 3, () => 0.9), 0);
});

test('drawStart stays inside [min, max] and never repeats the current start', () => {
  for (let i = 0; i < 200; i++) {
    const s = drawStart(10, 94, -1);
    assert.ok(s >= 10 && s <= 94);
  }
  for (let current = 10; current <= 94; current += 7) {
    assert.notEqual(drawStart(10, 94, current, () => (current - 10) / 85), current);
  }
  assert.equal(drawStart(10, 10, 10), 10);
});

test('drawEvenStart only returns even starts inside the range', () => {
  for (let i = 0; i < 200; i++) {
    const s = drawEvenStart(10, 19, -1);
    assert.equal(s % 2, 0);
    assert.ok(s >= 10 && s <= 19);
  }
  // pins the raw draw on the current start: the result must still move away
  for (let current = 10; current <= 18; current += 2) {
    const s = drawEvenStart(10, 19, current, () => (current - 10) / 10);
    assert.notEqual(s, current);
    assert.equal(s % 2, 0);
  }
  assert.equal(drawEvenStart(10, 10, 10, () => 0.9), 10);
});

test('buildFlashcardDeck creates one card per word and skips empty entries', () => {
  const dictionary = [
    { number: '00', words: [{ id: 1, word: 'alpha' }, { id: 2, word: 'beta' }] },
    { number: '01', words: [] },
    { number: '02', words: [{ id: 3, word: 'gamma' }] },
  ];
  const deck = buildFlashcardDeck(dictionary, 'code->word');
  assert.equal(deck.length, 3);
  assert.deepEqual(deck.map((c) => c.number), ['00', '00', '02']);
  assert.deepEqual(deck.map((c) => c.word), ['alpha', 'beta', 'gamma']);
  for (const card of deck) assert.equal(card.dir, 'code->word');
});

test('buildFlashcardDeck with random direction assigns a valid dir to every card', () => {
  const dictionary = [
    { number: '00', words: [{ id: 1, word: 'alpha' }, { id: 2, word: 'beta' }] },
    { number: '02', words: [{ id: 3, word: 'gamma' }] },
  ];
  const deck = buildFlashcardDeck(dictionary, 'random');
  assert.equal(deck.length, 3);
  for (const card of deck) assert.ok(['word->code', 'code->word'].includes(card.dir));
});

test('buildFlashcardDeck handles an empty dictionary', () => {
  assert.deepEqual(buildFlashcardDeck([]), []);
  assert.deepEqual(buildFlashcardDeck(undefined), []);
});

test('shuffle returns a permutation of the input', () => {
  const input = Array.from({ length: 20 }, (_, i) => i);
  const out = shuffle(input);
  assert.equal(out.length, input.length);
  assert.deepEqual([...out].sort((a, b) => a - b), input);
  assert.notEqual(out, input); // new array
});

test('loadJSON returns the fallback when the key is absent or localStorage is missing', () => {
  assert.equal(loadJSON('izipizy_nope', 42), 42);
  saveJSON('izipizy_noop', { a: 1 }); // must not throw without localStorage
});

test('formatTime renders MM:SS', () => {
  assert.equal(formatTime(0), '00:00');
  assert.equal(formatTime(75), '01:15');
  assert.equal(formatTime(600), '10:00');
});

test('shouldCacheResource: only pi is cached, stories and dictionary are fetched fresh', () => {
  // pi.txt is immutable, so pi may be cached for the session; stories and
  // dictionary change when the user edits them, so they must never be stale.
  assert.equal(shouldCacheResource('pi'), true);
  assert.equal(shouldCacheResource('stories'), false);
  assert.equal(shouldCacheResource('dictionary'), false);
});
