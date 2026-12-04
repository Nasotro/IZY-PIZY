# Training Modes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the Training page into a 4-mode training hub (Pi digit-by-digit / Block ×10 / Position / Dictionary flashcards), with zero backend changes.

**Architecture:** `pages/Training.svelte` becomes a thin shell (mode pills + settings modal) that loads pi digits and stories once and passes `{ pi, maxBookDigits, settings }` to the active mode component under `components/training/`. All exercise logic lives in pure, unit-tested helpers in `lib/training.js`; API caching lives in `lib/trainingData.js`.

**Tech Stack:** Svelte 5 installed but legacy syntax throughout (`on:click`, `$:`, `export let`) to match existing files; Vite 6; Tailwind 3; `node --test` (node v23) for unit tests; FastAPI backend untouched.

**Spec:** `docs/superpowers/specs/2026-11-29-training-modes-design.md`

## Global Constraints

- Svelte legacy syntax only (`on:click`, `$:`, `export let`) — every existing `.svelte` file uses it.
- UI copy in English, matching existing pages ("Reset", "Jump to…", "Correct!").
- Reuse retro classes/CSS vars from `app.css`: `btn-retro`, `btn-retro-primary` / `-secondary` / `-mustard`, `input-retro`, `shadow-retro`, `border-retro-thick`, `--color-accent`, `--color-success`, `--color-danger`, `--color-muted`, `--color-surface`.
- Min 44px touch targets on all buttons and inputs (`min-h-[44px] md:min-h-[48px]`).
- localStorage keys prefixed `izipizy_`.
- No backend changes. New modes verify client-side from cached `getAllPi()` / `getDictionary()` / `getStories()`.
- Every mode must be infinitely replayable (owner requirement): digit mode gets an explicit end-of-pi state with Restart; block mode gets a done state with Restart; position and flashcards are endless by design.
- Must keep working in offline local mode (`apiFetch` already handles it).
- Unit tests run with `node --test tests/*.test.js` from `izyPizy/frontend/` (node v23; the bare `node --test tests/` form fails on this Windows checkout because of the space in the path). Component verification = `npm run build` (there is no component test runner in this repo; keep components thin and put logic in `lib/training.js`).

## Review Focus

1. **Empty Story Book** — block/position modes must show a CTA to the Book, never crash. Pinned by `computeMaxBookDigits([]) === 0` unit test + component guard in Tasks 3–4.
2. **Stale persisted progress after the Book shrinks** — block group must be clamped into `[0, maxGroup-1]` on load. Pinned by `clampGroup` unit test in Task 1, used in Task 3.
3. **Position-mode boundary answers** — `answer + 10 > maxBookDigits` must be rejected; any occurrence inside the learned range accepted. Pinned by `isValidPositionAnswer` unit tests in Task 1.
4. **Digit mode at the end of pi** — `verifyDigit` returns 400 at `position >= pi.length`; the UI must show an end-of-pi state with Restart instead of bricking. Implemented in Task 2, verified by build + manual smoke.
5. **Flashcard deck with multi-word entries and empty dictionary** — one card per word, entries without words skipped, empty dictionary shows an empty state. Pinned by `buildFlashcardDeck` unit tests in Task 1 + guard in Task 5.

---

### Task 1: Pure training logic — `lib/training.js` + unit tests

**Files:**
- Create: `izyPizy/frontend/src/lib/training.js`
- Create: `izyPizy/frontend/src/lib/trainingData.js`
- Create: `izyPizy/frontend/tests/training.test.js`

**Interfaces:**
- Produces (consumed by all later tasks):
  - `MODES: [{ id: 'digit'|'block'|'position'|'flashcards', label: string }]` — labels: `'Pi · 1 by 1'`, `'Block ×10'`, `'Position'`, `'Flashcards'`
  - `computeMaxBookDigits(stories: Array<{ position: number }>): number` — `0` if empty, else `(max(position) + 1) * 10`
  - `clampGroup(g: number, maxGroup: number): number` — clamps into `[0, maxGroup-1]`; `0` if `maxGroup <= 0`
  - `shuffle<T>(arr: T[]): T[]` — new Fisher-Yates shuffled array
  - `expectedBlock(pi: string, group: number): string` — `pi.slice(group*10, group*10+10)`
  - `checkBlockAnswer(pi: string, group: number, input: string): boolean` — strict equality with `expectedBlock`
  - `isValidPositionAnswer(pi: string, maxBookDigits: number, bloc: string, answer: number): boolean` — true iff `answer >= 0`, `answer + 10 <= maxBookDigits`, and `pi.slice(answer, answer+10) === bloc`
  - `drawRandomGroup(maxGroup: number, rng: () => number = Math.random): number` — int in `[0, maxGroup-1]`
  - `buildFlashcardDeck(dictionary: Array<{ number: string, words: Array<{ id: number, word: string }> }>, direction: 'random'|'word->code'|'code->word' = 'random'): Array<{ number: string, word: string, dir: 'word->code'|'code->word' }>` — one card per word, entries with no words skipped; `dir` per card (random when `direction === 'random'`)
  - `loadJSON<T>(key: string, fallback: T): T` and `saveJSON(key: string, value: unknown): void` — safe when `localStorage` is undefined (node tests)
  - `formatTime(seconds: number): string` — `"MM:SS"` (moved from old Training.svelte)
- `lib/trainingData.js` produces (imports `./api.js`; NOT imported by the unit tests):
  - `loadPi(): Promise<string>` — cached `getAllPi().digits`
  - `loadStories(): Promise<Array>` — cached `getStories()`
  - `loadDictionary(): Promise<Array>` — cached `getDictionary()`
  - `loadBookCeiling(): Promise<{ maxBookDigits: number }>` — `loadStories()` + `computeMaxBookDigits`

- [ ] **Step 1: Write the failing tests** in `izyPizy/frontend/tests/training.test.js` (`node:test` + `node:assert/strict`, import `../src/lib/training.js`): `computeMaxBookDigits` empty → 0, `[{position:0},{position:4}]` → 50; `clampGroup(7, 5)` → 4, `clampGroup(-1, 5)` → 0, `clampGroup(3, 0)` → 0; `expectedBlock('31415926535...', 1)` → chars 10–19; `checkBlockAnswer` true/false; `isValidPositionAnswer` accepts the true offset, accepts another occurrence inside range, rejects `answer+10 > maxBookDigits`, rejects wrong block, rejects negative; `drawRandomGroup(5, () => 0.999)` → 4, `(() => 0)` → 0; `buildFlashcardDeck` with a 2-word entry + an empty entry + `direction:'code->word'` → 2 cards, all `dir` set, empty entry skipped; `direction:'random'` → every card has a valid `dir`; `shuffle` returns a permutation; `loadJSON` returns fallback when key absent / no localStorage; `formatTime(75)` → `'01:15'`.
- [ ] **Step 2: Run tests, verify they fail** — `cd izyPizy/frontend && node --test tests/` → module not found.
- [ ] **Step 3: Implement `lib/training.js`** with exactly the signatures above.
- [ ] **Step 4: Run tests, verify they pass** — `node --test tests/` → all PASS.
- [ ] **Step 5: Implement `lib/trainingData.js`** (thin module-level caches over `api.js`; no unit test — verified via build in Task 2).
- [ ] **Step 6: Commit** — `git add izyPizy/frontend/src/lib/training.js izyPizy/frontend/src/lib/trainingData.js izyPizy/frontend/tests/training.test.js && git commit -m "feat(training): pure training-mode helpers with unit tests"`

### Task 2: Shell `Training.svelte` + move digit mode to `TrainingDigit.svelte`

**Files:**
- Modify: `izyPizy/frontend/src/pages/Training.svelte` → becomes the shell
- Create: `izyPizy/frontend/src/components/training/TrainingDigit.svelte`
- Create: `izyPizy/frontend/src/components/training/DigitLines.svelte`

**Interfaces:**
- Consumes: `MODES`, `loadJSON/saveJSON`, `formatTime` from `lib/training.js`; `loadPi`, `loadBookCeiling` from `lib/trainingData.js`; `verifyDigit`, `getPi` from `lib/api.js` (digit mode only)
- Produces: shell renders `<svelte:component this={activeComponent} {pi} {maxBookDigits} {settings} />`; mode components receive props `{ pi: string, maxBookDigits: number, settings: { jumpEnabled: boolean, timerMode: boolean, errorMode: boolean } }` (flashcards ignores them). `DigitLines` receives `{ digits: string, cursorIndex: number }` and renders the existing 10-per-line pair layout with the pulsing `_` cursor.

- [ ] **Step 1: Create `DigitLines.svelte`** — extract the `digitLines`/`cursorLineIndex`/`cursorInLinePos` rendering from the old Training.svelte into a component with props `{ digits, cursorIndex }`.
- [ ] **Step 2: Create `TrainingDigit.svelte`** — move the old Training.svelte script + markup verbatim, adapted: `settings` comes from props (remove local `settings` state and `loadSettings/saveSettings` — the shell owns them now); `formatTime` imported from lib; keep `verifyDigit`, `izipizy_position`, jump, timer, errorMode, `saveResult` (payload gains `mode: 'digit'`). Add the **end-of-pi state**: `$: atEnd = pi.length > 0 && currentPosition >= pi.length` → render "End of pi reached — position {currentPosition}" + Restart button (calls existing `reset()`); skip the `verifyDigit` call when `atEnd`.
- [ ] **Step 3: Rewrite `Training.svelte` as the shell** — title `🧠 Training`; pill row from `MODES` (`btn-retro`, active = `btn-retro-primary`, `aria-pressed`); active mode id persisted in `izipizy_training_mode` (default `'digit'`); Settings button + the existing settings modal moved here unchanged (loads/saves `izipizy_training_settings`); on mount: `pi = await loadPi()`, `{ maxBookDigits } = await loadBookCeiling()`, pass as props; `{#if}` switch over the 4 mode components (digit/block/position/flashcards — block/position/flashcards components land in Tasks 3–5, so until then render a "Coming next" placeholder for them).
- [ ] **Step 4: Verify** — `cd izyPizy/frontend && npm run build` → PASS (Expected: vite build succeeds, no Svelte compile errors).
- [ ] **Step 5: Commit** — `git commit -m "refactor(training): shell with mode pills + digit mode component, end-of-pi state"`

### Task 3: Block mode — `TrainingBlock.svelte`

**Files:**
- Create: `izyPizy/frontend/src/components/training/TrainingBlock.svelte`
- Modify: `izyPizy/frontend/src/pages/Training.svelte` — replace the block placeholder with the real component.

**Interfaces:**
- Consumes: props `{ pi, maxBookDigits, settings }`; lib: `expectedBlock`, `checkBlockAnswer`, `clampGroup`, `loadJSON/saveJSON`, `formatTime`; `DigitLines`.
- State keys: `izipizy_block_group` (int), results appended to `izipizy_results` with `{ mode: 'block', position: group*10, date, duration }`.

- [ ] **Step 1: Implement the component** per spec: `maxGroup = maxBookDigits / 10`; if `maxGroup === 0` show CTA "Add stories in the Book first" (link `#/book`). Header "Group {g} / {maxGroup}"; `DigitLines` with `digits = pi.slice(0, g*10)` and cursor at `g*10`; one numeric input (`maxlength=10`, `inputmode=numeric`, Enter submits) + Validate button. On validate: `checkBlockAnswer(pi, g, input)` → correct: `g+1` (persist, clamp, green flash; if `g+1 >= maxGroup` show done state "All {maxGroup} learned blocks recalled" with **Restart from 0** and a link to `#/book`); wrong: red flash + reveal `expectedBlock(pi, g)`, and if `settings.errorMode` → game over (input disabled, `saveResult`, Restart resets `g` to 0). Timer: starts on first input when `settings.timerMode` (reuse the digit-mode pattern), `formatTime` display. Jump-to-group input (`0..maxGroup-1`) when `settings.jumpEnabled`.
- [ ] **Step 2: Wire it into the shell** (replace placeholder).
- [ ] **Step 3: Verify** — `npm run build` → PASS; unit tests still pass (`node --test tests/`).
- [ ] **Step 4: Commit** — `git commit -m "feat(training): block ×10 mode limited to Book coverage"`

### Task 4: Position mode — `TrainingPosition.svelte`

**Files:**
- Create: `izyPizy/frontend/src/components/training/TrainingPosition.svelte`
- Modify: `izyPizy/frontend/src/pages/Training.svelte` — replace the position placeholder.

**Interfaces:**
- Consumes: props `{ pi, maxBookDigits, settings }`; lib: `drawRandomGroup`, `expectedBlock`, `isValidPositionAnswer`, `loadJSON/saveJSON`, `formatTime`.
- State keys: `izipizy_position_score` = `{ solved: number, attempts: number }` (cumulative, shown in header); results appended to `izipizy_results` with `{ mode: 'position', position: solved, date, duration }`.

- [ ] **Step 1: Implement the component** per spec: `maxGroup = maxBookDigits / 10`; empty → CTA. Draw `g = drawRandomGroup(maxGroup)`, `bloc = expectedBlock(pi, g)`; display the bloc prominently (same pair style). Number input + Validate. Correct iff `isValidPositionAnswer(pi, maxBookDigits, bloc, answer)` → `solved++`, `attempts++`, persist, green flash, auto-draw next block. Wrong → `attempts++`, persist, red flash + reveal the answer (`g*10`, i.e. digits `g*10+1 – g*10+10`); `settings.errorMode` → game over + `saveResult` + Restart (resets counters to 0). **New block** button re-draws. Timer like the other pi modes.
- [ ] **Step 2: Wire into the shell.**
- [ ] **Step 3: Verify** — `npm run build` PASS; `node --test tests/` PASS.
- [ ] **Step 4: Commit** — `git commit -m "feat(training): position mode — find the position of a 10-digit block"`

### Task 5: Flashcards mode — `TrainingFlashcards.svelte`

**Files:**
- Create: `izyPizy/frontend/src/components/training/TrainingFlashcards.svelte`
- Modify: `izyPizy/frontend/src/pages/Training.svelte` — replace the flashcards placeholder.

**Interfaces:**
- Consumes: props `{}` (loads its own data via `loadDictionary()`); lib: `buildFlashcardDeck`, `shuffle`, `loadJSON/saveJSON`.
- State keys: `izipizy_flashcards_settings` = `{ direction: 'random'|'word->code'|'code->word' }`; `izipizy_flashcards` = `{ sessions: Array<{ date: string, total: number, ok: number }> (last 20), last: Record<string, boolean> }` keyed by `${number}:${word}`.

- [ ] **Step 1: Implement the component** per spec: on mount load dictionary; empty (no cards) → empty state "Add words in the Dictionary first" (link `#/dictionary`). Deck = `shuffle(buildFlashcardDeck(dictionary, direction))`. 3-way direction toggle above the deck (persisted). Card flow: question face (word or code per card `dir`) → **Reveal** button (also Space/Enter) → revealed face → two big buttons **I didn't know** (`btn-retro` danger styling) / **I knew it** (success styling; also keys `1`/`2`) → record `{ card, ok }` in session results, persist per-card `last` and push session on deck end, next card. End of deck → summary "{ok}/{total} ({pct}%)" + **Replay all** + **Replay missed** (missed = session results with `ok === false`). Progress indicator "Card {i}/{n}".
- [ ] **Step 2: Wire into the shell.**
- [ ] **Step 3: Verify** — `npm run build` PASS; `node --test tests/` PASS.
- [ ] **Step 4: Commit** — `git commit -m "feat(training): dictionary flashcards with self-assessment"`

### Task 6: Final integration and verification

**Files:**
- Modify: anything left over from the old Training.svelte (dead code), `izyPizy/frontend/src/pages/Training.svelte` final read-through.

- [ ] **Step 1: Read the final `Training.svelte` and all 4 mode components end-to-end** — no dead imports, no leftover placeholder, `App.svelte` untouched (git diff --name-only must not list it).
- [ ] **Step 2: Run the full verification** — `cd izyPizy/frontend && node --test tests/ && npm run build` → both PASS.
- [ ] **Step 3: Smoke check** — `npm run preview &` then `curl -s -o /dev/null -w "%{http_code}" http://localhost:4173/` → `200`; kill the server. (SPA shell only — interactive behavior is covered by build + unit tests; do a manual click-through of the 4 pills if a browser is available.)
- [ ] **Step 4: Commit** — `git commit -m "chore(training): final integration of multi-mode training page"`

---

## Self-review notes

- Spec coverage: mode selector + persistence (Task 2), digit move + end-of-pi (Task 2), Book ceiling `maxBookDigits` (Tasks 1–4), block mode (Task 3), position mode (Task 4), flashcards (Task 5), no backend changes (all tasks client-side), local mode (apiFetch), infinite replayability (Tasks 2–5 per spec decision #7).
- Type consistency: all mode components share the same props shape `{ pi, maxBookDigits, settings }`; lib signatures in Tasks 3–5 match Task 1 exactly.
- Proportion: components stay thin; all branching logic is in `lib/training.js` and unit-tested there.
