<script>
  import { onMount, tick } from 'svelte';
  import { expectedBlock, checkBlockAnswer, clampGroup, nextRandomGroup, loadJSON, saveJSON, formatTime } from '../../lib/training.js';

  // Props provided by the Training shell
  export let pi = '';
  export let maxBookDigits = 0;
  export let settings = { jumpEnabled: true, timerMode: false, errorMode: false };

  const LS_KEY = 'izipizy_block_start';
  const LS_MODE_KEY = 'izipizy_block_mode';

  // 'random' draws a new start after each correct answer, 'fixed' drills one start
  const stored = loadJSON(LS_MODE_KEY, { mode: 'random', fixedStart: 0 });
  let startMode = stored.mode === 'fixed' ? 'fixed' : 'random';
  let fixedStart = Number.isInteger(stored.fixedStart) ? stored.fixedStart : 0;
  let fixedValue = String(fixedStart);

  let start = loadJSON(LS_KEY, 0) || 0;
  let inputValue = '';
  let inputEl;
  /** @type {'correct' | 'wrong' | null} */
  let lastResult = null;
  let expected = '';
  let flashTimer;

  let timerRunning = false;
  let startTime = 0;
  let elapsedTime = 0;
  let timerInterval;
  let sessionStartTime = null;

  let errorStopped = false;

  // a block needs 10 digits, so the last valid start is 10 digits before the ceiling
  $: maxStart = Math.max(maxBookDigits - 10, 0);
  $: if (maxBookDigits >= 10) {
    const clamped = clampGroup(start, maxStart + 1);
    if (clamped !== start) { start = clamped; saveJSON(LS_KEY, start); }
  }

  function nextStart() {
    return startMode === 'fixed' ? clampGroup(fixedStart, maxStart + 1) : nextRandomGroup(maxStart + 1, start);
  }

  function clearFeedback() {
    lastResult = null;
    expected = '';
    inputValue = '';
    errorStopped = false;
  }

  function setMode(m) {
    startMode = m;
    start = nextStart();
    saveJSON(LS_KEY, start);
    saveJSON(LS_MODE_KEY, { mode: m, fixedStart });
    clearFeedback();
    resetTimer();
    tick().then(() => inputEl?.focus());
  }

  function applyFixedStart() {
    const n = parseInt(fixedValue, 10);
    fixedStart = clampGroup(isNaN(n) ? 0 : n, maxStart + 1);
    fixedValue = String(fixedStart);
    saveJSON(LS_MODE_KEY, { mode: startMode, fixedStart });
    if (startMode === 'fixed') {
      start = fixedStart;
      saveJSON(LS_KEY, start);
      clearFeedback();
      resetTimer();
    }
    tick().then(() => inputEl?.focus());
  }

  function startTimer() {
    if (!timerRunning && settings.timerMode) {
      timerRunning = true;
      startTime = Date.now();
      sessionStartTime = sessionStartTime || Date.now();
      timerInterval = setInterval(() => {
        elapsedTime = Math.floor((Date.now() - startTime) / 1000);
      }, 1000);
    }
  }

  function stopTimer() {
    if (timerRunning) {
      timerRunning = false;
      clearInterval(timerInterval);
    }
  }

  function resetTimer() {
    stopTimer();
    elapsedTime = 0;
    startTime = 0;
    sessionStartTime = null;
  }

  function saveResult() {
    if (settings.timerMode && sessionStartTime) {
      const results = loadJSON('izipizy_results', []);
      results.push({
        mode: 'block',
        position: start,
        date: new Date().toISOString(),
        duration: elapsedTime
      });
      saveJSON('izipizy_results', results);
    }
  }

  function submit() {
    if (errorStopped || maxBookDigits < 10) return;
    const input = inputValue.replace(/\D/g, '');
    if (input.length !== 10) return;
    inputValue = '';
    startTimer();

    clearTimeout(flashTimer);
    if (checkBlockAnswer(pi, start, input)) {
      lastResult = 'correct';
      expected = '';
      start = nextStart();
      saveJSON(LS_KEY, start);
      flashTimer = setTimeout(() => { lastResult = null; }, 600);
    } else {
      lastResult = 'wrong';
      expected = expectedBlock(pi, start);
      flashTimer = setTimeout(() => { lastResult = null; }, 1200);
      if (settings.errorMode) {
        stopTimer();
        saveResult();
        errorStopped = true;
      }
    }
    tick().then(() => inputEl?.focus());
  }

  function reset() {
    start = nextStart();
    saveJSON(LS_KEY, start);
    clearFeedback();
    resetTimer();
    tick().then(() => inputEl?.focus());
  }

  onMount(() => {
    if (maxBookDigits >= 10 && startMode === 'fixed') start = clampGroup(fixedStart, maxStart + 1);
    tick().then(() => inputEl?.focus());
  });
</script>

<div class="w-full flex flex-col items-center gap-4 md:gap-6">
  {#if maxBookDigits < 10}
    <div class="text-center py-12 space-y-4">
      <p class="text-lg md:text-xl font-display" style="color: var(--color-secondary);">No stories yet.</p>
      <p class="text-sm md:text-base" style="color: var(--color-muted);">Block mode trains on the 10-digit blocks covered by your Story Book. Add stories first.</p>
      <a href="#/book" class="inline-block min-h-[44px] md:min-h-[48px] px-6 md:px-8 text-sm md:text-base btn-retro btn-retro-primary leading-[44px] md:leading-[48px]">📖 Open the Book</a>
    </div>
  {:else}
    <div class="w-full text-center">
      <span class="font-mono text-xs md:text-sm tracking-[0.25em] uppercase" style="color: var(--color-muted);">Start position</span>
      <p class="text-5xl md:text-6xl lg:text-7xl font-display leading-none mt-1" style="color: var(--color-accent); text-shadow: 3px 3px 0 var(--color-bg-secondary);">
        {start} <span class="text-2xl md:text-3xl" style="color: var(--color-muted);">/ {maxStart}</span>
      </p>
      <p class="font-mono text-xs md:text-sm mt-1" style="color: var(--color-muted);">digits {start + 1}–{start + 10} of π</p>
      {#if settings.timerMode}
        <p class="text-2xl md:text-3xl font-mono font-bold mt-2" style="color: var(--color-secondary);">
          {formatTime(elapsedTime)}
        </p>
      {/if}
    </div>

    <div class="flex gap-2 justify-center flex-wrap" role="group" aria-label="Start position mode">
      <button
        on:click={() => setMode('random')}
        aria-pressed={startMode === 'random'}
        class="min-h-[44px] md:min-h-[48px] px-4 md:px-5 text-sm md:text-base btn-retro {startMode === 'random' ? 'btn-retro-primary' : 'btn-retro-secondary'}"
      >
        🎲 Random
      </button>
      <button
        on:click={() => setMode('fixed')}
        aria-pressed={startMode === 'fixed'}
        class="min-h-[44px] md:min-h-[48px] px-4 md:px-5 text-sm md:text-base btn-retro {startMode === 'fixed' ? 'btn-retro-primary' : 'btn-retro-secondary'}"
      >
        📍 Fixed start
      </button>
    </div>

    {#if startMode === 'fixed'}
      <div class="w-full max-w-md">
        <label class="block text-sm md:text-base font-mono font-bold uppercase tracking-wider mb-2" style="color: var(--color-secondary);" for="block-start-input">
          Start at (0–{maxStart})
        </label>
        <input
          id="block-start-input"
          type="number"
          min="0"
          max={maxStart}
          bind:value={fixedValue}
          on:change={applyFixedStart}
          on:keydown={(e) => { if (e.key === 'Enter') applyFixedStart(); }}
          class="w-full min-h-[44px] md:min-h-[48px] input-retro px-3 font-mono text-sm md:text-base"
        />
      </div>
    {/if}

    <div class="w-full max-w-md flex flex-col items-center gap-3">
      <input
        bind:this={inputEl}
        bind:value={inputValue}
        on:keydown={(e) => { if (e.key === 'Enter') submit(); }}
        inputmode="numeric"
        maxlength="10"
        autocomplete="off"
        spellcheck="false"
        disabled={errorStopped}
        aria-label="Enter the next 10 digits of pi"
        class="w-full min-h-[44px] md:min-h-[48px] input-retro px-3 text-center font-mono text-2xl md:text-3xl font-bold tracking-[0.3em]"
        style={lastResult === 'correct'
          ? 'border-color: var(--color-success); color: var(--color-success);'
          : lastResult === 'wrong'
          ? 'border-color: var(--color-danger); color: var(--color-danger); animation: shake 0.35s ease;'
          : ''}
      />
      <button
        on:click={submit}
        disabled={errorStopped}
        class="min-h-[44px] md:min-h-[48px] px-8 md:px-10 text-base md:text-lg btn-retro btn-retro-primary w-full"
      >
        Validate
      </button>
    </div>

    <div class="h-8 md:h-10 text-center">
      {#if errorStopped}
        <p class="font-display text-xl md:text-2xl" style="color: var(--color-danger);">GAME OVER!</p>
      {:else if lastResult === 'correct'}
        <p class="w-full text-center text-lg md:text-xl font-mono font-bold uppercase tracking-widest animate-pulse" style="color: var(--color-success);">✓ Correct!</p>
      {:else if lastResult === 'wrong'}
        <p class="w-full text-center text-lg md:text-xl font-mono font-bold uppercase tracking-widest" style="color: var(--color-danger);">
          ✗ Wrong! Expected: <span class="font-mono">{expected}</span>
        </p>
      {/if}
    </div>

    {#if errorStopped}
      <div class="flex flex-col items-center gap-4 w-full">
        <p class="text-base md:text-lg">Missed the block at position <span class="font-bold text-theme-accent">{start}</span></p>
        <button
          on:click={reset}
          class="min-h-[44px] md:min-h-[48px] px-8 md:px-10 text-base md:text-lg btn-retro btn-retro-primary"
        >
          🔄 Restart
        </button>
      </div>
    {:else}
      <div class="flex gap-3 w-full justify-center flex-wrap">
        <button
          on:click={reset}
          class="min-h-[44px] md:min-h-[48px] px-6 md:px-8 text-sm md:text-base btn-retro btn-retro-secondary"
        >
          Reset
        </button>
      </div>
    {/if}
  {/if}
</div>

<style>
  @keyframes shake {
    0%, 100% { transform: translateX(0); }
    20% { transform: translateX(-8px); }
    40% { transform: translateX(8px); }
    60% { transform: translateX(-6px); }
    80% { transform: translateX(6px); }
  }
</style>
