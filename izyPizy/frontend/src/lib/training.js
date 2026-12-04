// Pure training-mode helpers. No imports from api.js/firebase on purpose:
// this file must stay unit-testable with `node --test` (see tests/training.test.js).

export const MODES = [
  { id: 'digit', label: 'Pi · 1 by 1' },
  { id: 'block', label: 'Block ×10' },
  { id: 'position', label: 'Position' },
  { id: 'flashcards', label: 'Flashcards' },
];

// The Story Book covers 10-digit groups; a story at position p covers pi digits
// p*10 .. p*10+9. The training ceiling is everything up to the max position.
export function computeMaxBookDigits(stories) {
  if (!Array.isArray(stories) || stories.length === 0) return 0;
  return (Math.max(...stories.map((s) => s.position)) + 1) * 10;
}

export function clampGroup(g, maxGroup) {
  if (!Number.isFinite(g) || maxGroup <= 0) return 0;
  return Math.min(Math.max(Math.trunc(g), 0), maxGroup - 1);
}

export function shuffle(arr) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// A block is any 10 consecutive digits: `start` is a digit index, not a group number.
export function expectedBlock(pi, start) {
  return pi.slice(start, start + 10);
}

export function checkBlockAnswer(pi, start, input) {
  return input === expectedBlock(pi, start);
}

export function isValidPositionAnswer(pi, maxBookDigits, bloc, answer) {
  if (!Number.isInteger(answer) || answer < 0) return false;
  if (answer + 10 > maxBookDigits) return false;
  return pi.slice(answer, answer + 10) === bloc;
}

export function drawRandomGroup(maxGroup, rng = Math.random) {
  if (maxGroup <= 0) return 0;
  return Math.floor(rng() * maxGroup);
}

// Next random group, never the one just answered (block mode is not sequential).
export function nextRandomGroup(maxGroup, current, rng = Math.random) {
  if (maxGroup <= 1) return 0;
  const g = drawRandomGroup(maxGroup, rng);
  // Same group: step forward by 1..maxGroup-1, wrapping around.
  return g === current ? (g + 1 + drawRandomGroup(maxGroup - 1, rng)) % maxGroup : g;
}

// A block start needs 10 digits of context before it, hence min = 10.
export function drawStart(min, max, current, rng = Math.random) {
  if (max <= min) return min;
  return min + nextRandomGroup(max - min + 1, current - min, rng);
}

// Even starts keep the 2-digit pairs aligned (min assumed even); never the current one.
export function drawEvenStart(min, max, current, rng = Math.random) {
  const pairs = Math.floor((max - min) / 2) + 1;
  return min + 2 * nextRandomGroup(pairs, Math.floor((current - min) / 2), rng);
}

export function buildFlashcardDeck(dictionary, direction = 'random') {
  const deck = [];
  for (const entry of dictionary ?? []) {
    for (const w of entry.words ?? []) {
      const word = (w.word ?? '').trim();
      if (!word) continue;
      const dir =
        direction === 'random'
          ? Math.random() < 0.5
            ? 'word->code'
            : 'code->word'
          : direction;
      deck.push({ number: entry.number, word, dir });
    }
  }
  return deck;
}

// Only immutable resources may be cached for the session. pi.txt never
// changes, but stories and the dictionary change whenever the user edits
// them, so they must be fetched fresh on every call (see trainingData.js).
const CACHEABLE_RESOURCES = new Set(['pi']);

export function shouldCacheResource(name) {
  return CACHEABLE_RESOURCES.has(name);
}

const hasLocalStorage = () => typeof localStorage !== 'undefined';

export function loadJSON(key, fallback) {
  if (!hasLocalStorage()) return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function saveJSON(key, value) {
  if (!hasLocalStorage()) return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full or blocked — training state is best-effort
  }
}

export function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}
