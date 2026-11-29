# Design: Training Modes (multi-exercise Training page)

Date: 2026-11-29
Status: draft — awaiting owner approval

## Intent and why

The Training page today supports a single exercise: guessing pi digits one by
one at a running position (verified server-side via `POST /api/train/verify`).
The owner wants to train more broadly, because the point of training is both to
memorize pi and to make his memorization method (pi digits -> dictionary
2-digit codes -> stories) easier to use:

1. Recall the **next 10 digits as a block** at the current position.
2. See a **10-digit block and guess its position** in pi.
3. **Flashcard review of the personal dictionary** (word <-> 2-digit code),
   self-assessed ("I knew it" / "I didn't") instead of typed answers.

Modes must stay **separate** — no mixed "chain" exercise that links digits to
words in one flow.

## Goals

- A mode selector (retro pill tabs) at the top of the existing Training page
  with 4 modes: `digit` (existing), `block`, `position`, `flashcards`.
- `block` and `position` are limited to the range **already covered by the
  Story Book**: `maxBookDigits = (max(stories.position) + 1) * 10`. Testing
  beyond what the user has learned is pointless. If the Book is empty, these
  modes show a call-to-action to add stories first.
- Flashcards use the user's own dictionary (`GET /api/dictionary`), only
  entries with at least one word, one card per word.
- All new checks run **client-side** from cached `getAllPi()` (pi.txt is 999
  bytes, ~1000 digits), `getDictionary()` and `getStories()`. **No backend
  changes.**
- Visual consistency with the existing retro theme (`btn-retro` classes, CSS
  variables), Svelte 4 syntax (`on:click`, `$:`), min 44px touch targets,
  keyboard shortcuts where natural.
- Must keep working in offline local mode (all calls already go through
  `apiFetch`, which handles local mode).

## Non-goals

- No other constants (e, sqrt2, phi) in this pass.
- No mixed/chained mode, no spaced repetition, no server-side stats/leaderboards.
- No routing changes (no new hash routes), no changes to the existing
  `/api/train/verify` endpoint or to the `digit` mode behavior.

## Constraints

- Frontend: Svelte 4, hash routing in `App.svelte` untouched.
- `GET /api/pi?length=` is capped at 1000 server-side; `GET /api/pi/all`
  returns the full ~1000-digit string — cheap enough to cache in memory.
- Book semantics: `story.position` is a 10-digit group index; it covers pi
  digits `position*10 .. position*10+9` (see `Book.svelte` and
  `routers/stories.py::_get_numbers_for_position`).
- localStorage keys are prefixed `izipizy_`.
- Existing settings (`jumpEnabled`, `timerMode`, `errorMode`, stored in
  `izipizy_training_settings`) stay global and apply to the three pi modes.

## Approaches considered

| Approach | Verdict |
|---|---|
| A. Tabs inside the Training page: `Training.svelte` becomes a shell with a pill selector; each mode is a component under `components/training/`; active mode persisted in localStorage | **Chosen.** No routing change, per-mode isolated state, existing code moves as-is. |
| B. Separate hash routes (`#/training/block`, ...) with nav entries | Rejected: nav clutter, touches `App.svelte` routing, URLs bring no value here. |
| C. One mixed "session" mode chaining digits -> words -> stories | Rejected by the owner: wants separate exercises. |

## Design

### Files

```
frontend/src/pages/Training.svelte                  -> shell: title, mode pills, settings button + existing settings modal, renders active mode
frontend/src/components/training/TrainingDigit.svelte      <- current Training.svelte logic, moved verbatim
frontend/src/components/training/TrainingBlock.svelte      <- new: "next 10 digits"
frontend/src/components/training/TrainingPosition.svelte   <- new: "find position of this 10-digit block"
frontend/src/components/training/TrainingFlashcards.svelte <- new: dictionary flashcards
frontend/src/lib/training.js                           <- mode registry, localStorage helpers, shuffle, computeMaxBookDigits(), shared pi/stories/dictionary cache
```

### Shell (`Training.svelte`)

```
🧠 Training
[ Pi 1-by-1 ][ Block ×10 ][ Position ][ Flashcards ]   <- pills (btn-retro, active = btn-retro-primary, aria-pressed)
<active mode component, receives props: pi, maxBookDigits, settings, onSettingsChange>
[⚙️ Settings]                                            <- shell-level, existing modal unchanged
```

- Active mode persisted in `izipizy_training_mode`.
- Loads `getAllPi()` and `getStories()` once (module-level cache in
  `lib/training.js`); passes `pi` (string) and `maxBookDigits` down as props.
  Dictionary is loaded lazily by the flashcards mode (also cached).

### Mode `digit` (existing)

Moved verbatim into `TrainingDigit.svelte`. Keeps server verification
(`verifyDigit`), `izipizy_position`, jump, timer, errorMode, context fetch.

### Mode `block` — "the next 10"

- State: current group `g` (0-based), persisted in `izipizy_block_group`.
  `maxGroup = maxBookDigits / 10` (number of story groups). Empty Book ->
  empty state with a link/CTA to the Book page.
- UI: "Group g / maxGroup" header, the already-validated digits
  (`pi.slice(0, g*10)`) rendered in the same 10-per-line pair style as the
  digit mode, one numeric input (`maxlength=10`, `inputmode=numeric`) +
  Validate button (Enter submits).
- Check (client-side): `input === pi.slice(g*10, g*10+10)`.
  - Correct -> `g+1`, persist, green flash, scroll digits.
  - Wrong -> red flash, reveal the expected block; if `errorMode`, game over +
    timer result saved (same `saveResult` logic as digit mode).
- Timer starts on first input. Jump-to-group input (0..maxGroup-1).

### Mode `position` — "where is this 10-digit block?"

- Draws a random block aligned on a story group:
  `g = random(0..maxGroup-1)`, `bloc = pi.slice(g*10, g*10+10)`.
  Displays the bloc prominently.
- Input: a number + Validate. Correct iff `0 <= answer`,
  `answer + 10 <= maxBookDigits` and `pi.slice(answer, answer+10) === bloc`
  (any valid occurrence inside the learned range is accepted).
- Feedback correct/wrong + "New block" button. Session counters
  `{ solved, attempts }` persisted in `izipizy_position_score`.
  Timer and errorMode behave like the other pi modes (errorMode: first wrong
  answer = game over, shows the correct position).

### Mode `flashcards` — dictionary, self-assessed

- Deck built from `getDictionary()`: entries with >= 1 word -> one card per
  word `{ number, word }`. Shuffled at each session start.
- Direction per card: `word->code` (show the word, the answer is the 2-digit
  code) or `code->word` (show the code, the answer is the word). Default:
  random per card; a 3-way local toggle above the deck: Aléatoire /
  Mot→Code / Code→Mot.
- Flow per card:
  1. question face shown, button **Révéler** (Space / Enter)
  2. revealed face shown, two big buttons **Je savais pas** (danger) /
     **Je savais** (success)
  3. self-assessment recorded, next card.
- End of deck -> summary screen (X cards, Y % knew) with **Rejouer** and
  **Rejouer les ratées** buttons.
- Persistence `izipizy_flashcards`: per-card last result (number+word ->
  ok/ko) and last 20 sessions (date, total, ok). No spaced repetition in V1.
- Keyboard: Space = reveal, `1` = didn't know, `2` = knew (buttons stay the
  primary targets, min 44px).

### Settings

The existing settings modal (jumpEnabled, timerMode, errorMode) stays in the
shell, stored in `izipizy_training_settings`, passed as a prop to the three
pi modes. Flashcards ignores timer/errorMode/jump.

## Decisions from builder check (2026-11-29)

The builder-check review raised 6 questions. Resolution of each:

1. **Block-mode progress vs digit-mode progress: fully independent.** The owner
   asked for separate exercises, so `block` keeps its own key
   `izipizy_block_group` (init 0 when absent) and never reads or writes
   `izipizy_position`. Same for `position` mode. No migration of existing users.
2. **"Covered by the Book" = contiguous range `0..max(position)`.** The owner
   said "jusqu'au max de ce que le book a", so gaps left by deleted stories are
   included: `maxBookDigits = (max(stories.position)+1)*10`, all groups
   `0..maxGroup-1` are fair game.
3. **Position-mode counters are cumulative**, persisted in
   `izipizy_position_score` as `{ solved, attempts }` all-time totals, shown in
   the mode header.
4. **Block-mode terminal state:** when `g+1 == maxGroup`, show a done state
   ("All N learned blocks recalled") with **Restart from 0** and a CTA to add
   stories in the Book. Persisted progress stays at `maxGroup` until the user
   restarts.
5. **errorMode restart semantics mirror the digit mode:** Restart resets that
   mode's own progress to 0. `izipizy_results` entries gain a `mode` field
   (`digit` | `block` | `position`); `position` in the payload is the digit
   offset (`g*10` for block, the solved count for position mode). Nothing reads
   `izipizy_results` in the frontend today; kept for future stats.
6. **"Rejouer les ratées" = cards marked "Je savais pas" in the session just
   finished** (session-local array). The per-card last result is still persisted
   in `izipizy_flashcards` for future use but is not used by this button in V1.
7. **Infinite replayability (owner requirement): every mode must be replayable
   endlessly.**
   - `digit`: when the position reaches the end of pi (~999 digits), show an
     "end of pi reached" state with a Restart button (reset to 0), and handle
     the `verifyDigit` 400 gracefully instead of silently ignoring it.
   - `block`: the done state at `maxGroup` offers Restart; when the Book grows,
     `maxGroup` grows, so the mode extends automatically.
   - `position`: random draws by design, endless; counters are cumulative.
   - `flashcards`: reshuffle + "Rejouer" / "Rejouer les ratées", endless.

## Builder's calls (defaults chosen; flag if you disagree)

- Block/position ceiling = Book coverage: `maxBookDigits = (max(stories.position)+1)*10`;
  empty Book -> CTA instead of the exercise.
- Position mode: block aligned on a 10-digit group; the expected answer is the
  digit offset of the block start; any occurrence within the learned range is
  accepted.
- Flashcards: one card per word; direction random per card by default, with a
  3-way toggle.
- New modes verify client-side only; `digit` keeps its server-side verify.

## Left to the builder

Exact component prop shapes, CSS details within the retro theme, and how the
digit mode's context fetch is reconciled with the cached `pi` string (may keep
its existing `getPi` call for a minimal diff).
