// Loaders for the data shared by all training modes.
// Thin wrappers over api.js (which handles Firebase vs local mode).
// Only resources marked cacheable in training.js are cached for the session
// (pi is immutable); stories and dictionary are fetched fresh every call so
// edits made in another page are picked up on the next navigation.

import { getAllPi, getStories, getDictionary } from './api.js';
import { computeMaxBookDigits, shouldCacheResource } from './training.js';

const caches = new Map();

async function loadResource(name, fetcher) {
  if (shouldCacheResource(name)) {
    if (!caches.has(name)) caches.set(name, fetcher());
    return caches.get(name);
  }
  return fetcher();
}

export function loadPi() {
  return loadResource('pi', async () => (await getAllPi()).digits);
}

export function loadStories() {
  return loadResource('stories', () => getStories());
}

export function loadDictionary() {
  return loadResource('dictionary', () => getDictionary());
}

export async function loadBookCeiling() {
  const stories = await loadStories();
  return { maxBookDigits: computeMaxBookDigits(stories) };
}
