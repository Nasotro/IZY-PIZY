// Cached loaders for the data shared by all training modes.
// Thin wrappers over api.js (which handles Firebase vs local mode) so each
// resource is fetched once per session.

import { getAllPi, getStories, getDictionary } from './api.js';
import { computeMaxBookDigits } from './training.js';

let piCache = null;
let storiesCache = null;
let dictionaryCache = null;

export async function loadPi() {
  if (piCache === null) {
    piCache = (await getAllPi()).digits;
  }
  return piCache;
}

export async function loadStories() {
  if (storiesCache === null) {
    storiesCache = await getStories();
  }
  return storiesCache;
}

export async function loadDictionary() {
  if (dictionaryCache === null) {
    dictionaryCache = await getDictionary();
  }
  return dictionaryCache;
}

export async function loadBookCeiling() {
  const stories = await loadStories();
  return { maxBookDigits: computeMaxBookDigits(stories) };
}
