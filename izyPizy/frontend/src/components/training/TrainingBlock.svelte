<script>
  import { onMount, tick } from 'svelte';
  import { expectedBlock, checkBlockAnswer, drawStart, drawEvenStart, loadJSON, saveJSON, formatTime } from '../../lib/training.js';

  // Props provided by the Training shell
  export let pi = '';
  export let maxBookDigits = 0;
  export let settings = { jumpEnabled: true, timerMode: false, errorMode: false };

  const LS_KEY = 'izipizy_block_start';
  const LS_MODE_KEY = 'izipizy_block_mode';

  // 'random' starts anywhere, 'even' keeps every block on an even digit index (pairs aligned)
  const stored = loadJSON(LS_MODE_KEY, { mode: 'random' });
  let startMode = stored.mode === 'even' ? 'even' : 'random';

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

  // the prompt shows the 10 digits before the block, so a start needs >= 10 digits of context
  $: maxStart = Math.max(maxBookDigits - 10, 0);
  $: if (maxBookDigits >= 20) {
    const clamped = Math.min(Math.max(start, 10), maxStart);
    if (clamped !== start) { start = clamped; saveJSON(LS_KEY, start); }
  }
  $: context = pi.slice(Math.max(start - 10, 0), start);

  function nextStart() {
    return startMode === 'even' ? drawEvenStart(10, maxStart, start) : drawStart(10, maxStart, start);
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
    saveJSON(LS_MODE_KEY, { mode: m });
    clearFeedback();
    resetTimer();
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
    if (errorStopped || maxBookDigits < 20) return;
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
    tick().then(() => inputEl?.focus());
  });
</script>

<div class="w-full flex flex-col items-center gap-4 md:gap-6">
  {#if maxBookDigits < 20}
    <div class="text-center py-12 space-y-4">
      <p class="text-lg md:text-xl font-display" style="color: var(--color-secondary);">Not enough covered yet.</p>
      <p class="text-sm md:text-base" style="color: var(--color-muted);">Block mode shows 10 known digits and asks for the next 10, so it needs at least 20 digits covered by your Story Book.</p>
      <a href="#/book" class="inline-block min-h-[44px] md:min-h-[48px] px-6 md:px-8 text-sm md:text-base btn-retro btn-retro-primary leading-[44px] md:leading-[48px]">📖 Open the Book</a>
    </div>
  {:else}
    <div class="w-full text-center">
      <span class="font-mono text-xs md:text-sm tracking-[0.25em] uppercase" style="color: var(--color-muted);">Known</span>
      <p class="font-mono text-3xl md:text-4xl lg:text-5xl font-bold tracking-[0.2em] mt-1 select-none" style="color: var(--color-secondary);">
        {context}
      </p>
      <p class="font-mono text-xs md:text-sm mt-2" style="color: var(--color-muted);">Type the next 10 digits</p>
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
        on:click={() => setMode('even')}
        aria-pressed={startMode === 'even'}
        class="min-h-[44px] md:min-h-[48px] px-4 md:px-5 text-sm md:text-base btn-retro {startMode === 'even' ? 'btn-retro-primary' : 'btn-retro-secondary'}"
      >
        ✌️ Even start
      </button>
    </div>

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
        <p class="text-base md:text-lg">Missed that block.</p>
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
