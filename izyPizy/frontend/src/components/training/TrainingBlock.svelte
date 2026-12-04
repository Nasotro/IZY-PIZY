<script>
  import { onMount, tick } from 'svelte';
  import { expectedBlock, checkBlockAnswer, clampGroup, nextRandomGroup, loadJSON, saveJSON, formatTime } from '../../lib/training.js';
  import DigitLines from './DigitLines.svelte';

  // Props provided by the Training shell
  export let pi = '';
  export let maxBookDigits = 0;
  export let settings = { jumpEnabled: true, timerMode: false, errorMode: false };

  const LS_KEY = 'izipizy_block_group';

  let group = loadJSON(LS_KEY, 0) || 0;
  let inputValue = '';
  let inputEl;
  let digitsContainer;
  /** @type {'correct' | 'wrong' | null} */
  let lastResult = null;
  let expected = '';
  let flashTimer;

  let jumpOpen = false;
  let jumpValue = '';

  let timerRunning = false;
  let startTime = 0;
  let elapsedTime = 0;
  let timerInterval;
  let sessionStartTime = null;

  let errorStopped = false;

  $: maxGroup = Math.floor(maxBookDigits / 10);
  // group may equal maxGroup (done state); clamp only stale values beyond it
  $: if (maxGroup > 0 && group > maxGroup - 1) { group = maxGroup - 1; saveJSON(LS_KEY, group); }
  $: done = maxGroup > 0 && group >= maxGroup;
  $: knownDigits = pi.slice(0, group * 10);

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
        position: group * 10,
        date: new Date().toISOString(),
        duration: elapsedTime
      });
      saveJSON('izipizy_results', results);
    }
  }

  function submit() {
    if (done || errorStopped) return;
    const input = inputValue.replace(/\D/g, '');
    if (input.length !== 10) return;
    inputValue = '';
    startTimer();

    clearTimeout(flashTimer);
    if (checkBlockAnswer(pi, group, input)) {
      lastResult = 'correct';
      expected = '';
      group = nextRandomGroup(maxGroup, group);
      saveJSON(LS_KEY, group);
      flashTimer = setTimeout(() => { lastResult = null; }, 600);
    } else {
      lastResult = 'wrong';
      expected = expectedBlock(pi, group);
      flashTimer = setTimeout(() => { lastResult = null; }, 1200);
      if (settings.errorMode) {
        stopTimer();
        saveResult();
        errorStopped = true;
      }
    }
    tick().then(() => {
      if (digitsContainer) digitsContainer.scrollTop = digitsContainer.scrollHeight;
      inputEl?.focus();
    });
  }

  function reset() {
    group = maxGroup > 0 ? nextRandomGroup(maxGroup, -1) : 0;
    saveJSON(LS_KEY, group);
    lastResult = null;
    expected = '';
    inputValue = '';
    errorStopped = false;
    resetTimer();
    tick().then(() => inputEl?.focus());
  }

  function openJump() {
    jumpOpen = true;
    jumpValue = String(Math.min(group, Math.max(maxGroup - 1, 0)));
  }

  function confirmJump() {
    const n = parseInt(jumpValue, 10);
    if (!isNaN(n) && n >= 0 && maxGroup > 0) {
      group = clampGroup(n, maxGroup);
      saveJSON(LS_KEY, group);
      lastResult = null;
      expected = '';
    }
    jumpOpen = false;
    tick().then(() => inputEl?.focus());
  }

  function cancelJump() {
    jumpOpen = false;
    tick().then(() => inputEl?.focus());
  }

  onMount(() => {
    tick().then(() => inputEl?.focus());
  });
</script>

<div class="w-full flex flex-col items-center gap-4 md:gap-6">
  {#if maxGroup === 0}
    <div class="text-center py-12 space-y-4">
      <p class="text-lg md:text-xl font-display" style="color: var(--color-secondary);">No stories yet.</p>
      <p class="text-sm md:text-base" style="color: var(--color-muted);">Block mode trains on the 10-digit groups covered by your Story Book. Add stories first.</p>
      <a href="#/book" class="inline-block min-h-[44px] md:min-h-[48px] px-6 md:px-8 text-sm md:text-base btn-retro btn-retro-primary leading-[44px] md:leading-[48px]">📖 Open the Book</a>
    </div>
  {:else}
    <div class="w-full text-center">
      <span class="font-mono text-xs md:text-sm tracking-[0.25em] uppercase" style="color: var(--color-muted);">Group (10 digits)</span>
      <p class="text-5xl md:text-6xl lg:text-7xl font-display leading-none mt-1" style="color: var(--color-accent); text-shadow: 3px 3px 0 var(--color-bg-secondary);">
        {group} <span class="text-2xl md:text-3xl" style="color: var(--color-muted);">/ {maxGroup}</span>
      </p>
      {#if settings.timerMode}
        <p class="text-2xl md:text-3xl font-mono font-bold mt-2" style="color: var(--color-secondary);">
          {formatTime(elapsedTime)}
        </p>
      {/if}
    </div>

    <DigitLines digits={knownDigits} cursorIndex={group * 10} bind:scrollEl={digitsContainer} />

    {#if done}
      <div class="flex flex-col items-center gap-4 w-full">
        <p class="text-base md:text-lg text-center">All <span class="font-bold text-theme-accent">{maxGroup}</span> learned blocks recalled!</p>
        <div class="flex gap-3 justify-center flex-wrap">
          <button
            on:click={reset}
            class="min-h-[44px] md:min-h-[48px] px-8 md:px-10 text-base md:text-lg btn-retro btn-retro-primary"
          >
            🔄 Restart from 0
          </button>
          <a href="#/book" class="min-h-[44px] md:min-h-[48px] px-6 md:px-8 text-sm md:text-base btn-retro btn-retro-secondary leading-[44px] md:leading-[48px]">📖 Add stories</a>
        </div>
      </div>
    {:else}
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
          <p class="text-base md:text-lg">You reached group <span class="font-bold text-theme-accent">{group}</span></p>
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
          {#if settings.jumpEnabled}
            <button
              on:click={openJump}
              class="min-h-[44px] md:min-h-[48px] px-6 md:px-8 text-sm md:text-base btn-retro btn-retro-mustard"
            >
              Jump to…
            </button>
          {/if}
        </div>
      {/if}
    {/if}

    {#if jumpOpen}
      <div class="w-full rounded-lg border-2 p-5 md:p-6 shadow-retro space-y-3" style="border-color: var(--color-accent); background-color: var(--color-surface);">
        <label class="block text-sm md:text-base font-mono font-bold uppercase tracking-wider" style="color: var(--color-secondary);" for="block-jump-input">
          Jump to group (0–{maxGroup - 1})
        </label>
        <input
          id="block-jump-input"
          type="number"
          min="0"
          max={Math.max(maxGroup - 1, 0)}
          bind:value={jumpValue}
          on:keydown={(e) => { if (e.key === 'Enter') confirmJump(); if (e.key === 'Escape') cancelJump(); }}
          class="w-full min-h-[44px] md:min-h-[48px] input-retro px-3 font-mono text-sm md:text-base"
        />
        <div class="flex gap-3 justify-end">
          <button
            on:click={cancelJump}
            class="min-h-[44px] md:min-h-[48px] px-4 md:px-5 text-sm md:text-base btn-retro btn-retro-secondary"
          >
            Cancel
          </button>
          <button
            on:click={confirmJump}
            class="min-h-[44px] md:min-h-[48px] px-4 md:px-5 text-sm md:text-base btn-retro btn-retro-primary"
          >
            Go
          </button>
        </div>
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
