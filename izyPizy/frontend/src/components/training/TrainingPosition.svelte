<script>
  import { onMount, tick } from 'svelte';
  import { nextRandomGroup, expectedBlock, isValidPositionAnswer, loadJSON, saveJSON, formatTime } from '../../lib/training.js';

  // Props provided by the Training shell
  export let pi = '';
  export let maxBookDigits = 0;
  export let settings = { jumpEnabled: true, timerMode: false, errorMode: false };

  const LS_SCORE_KEY = 'izipizy_position_score';

  let score = loadJSON(LS_SCORE_KEY, { solved: 0, attempts: 0 });
  if (typeof score.solved !== 'number') score = { solved: 0, attempts: 0 };

  let bloc = '';
  let blocGroup = 0;
  let inputValue = '';
  let inputEl;
  /** @type {'correct' | 'wrong' | null} */
  let lastResult = null;
  let revealedAnswer = null;
  let flashTimer;

  let timerRunning = false;
  let startTime = 0;
  let elapsedTime = 0;
  let timerInterval;
  let sessionStartTime = null;

  let errorStopped = false;

  $: maxGroup = Math.floor(maxBookDigits / 10);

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
        mode: 'position',
        position: score.solved,
        date: new Date().toISOString(),
        duration: elapsedTime
      });
      saveJSON('izipizy_results', results);
    }
  }

  function saveScore() {
    saveJSON(LS_SCORE_KEY, score);
  }

  function drawBlock() {
    if (maxGroup <= 0) return;
    blocGroup = nextRandomGroup(maxGroup, blocGroup);
    bloc = expectedBlock(pi, blocGroup * 10);
    lastResult = null;
    revealedAnswer = null;
    inputValue = '';
    tick().then(() => inputEl?.focus());
  }

  function submit() {
    if (errorStopped || maxGroup === 0) return;
    const answer = parseInt(inputValue, 10);
    if (isNaN(answer)) return;
    inputValue = '';
    startTimer();

    clearTimeout(flashTimer);
    score.attempts += 1;
    if (isValidPositionAnswer(pi, maxBookDigits, bloc, answer)) {
      score.solved += 1;
      saveScore();
      lastResult = 'correct';
      flashTimer = setTimeout(() => { lastResult = null; }, 600);
      drawBlock();
    } else {
      saveScore();
      lastResult = 'wrong';
      revealedAnswer = blocGroup * 10;
      flashTimer = setTimeout(() => { lastResult = null; }, 1500);
      if (settings.errorMode) {
        stopTimer();
        saveResult();
        errorStopped = true;
      }
    }
  }

  function reset() {
    score = { solved: 0, attempts: 0 };
    saveScore();
    lastResult = null;
    revealedAnswer = null;
    inputValue = '';
    errorStopped = false;
    resetTimer();
    drawBlock();
  }

  onMount(() => {
    drawBlock();
    tick().then(() => inputEl?.focus());
  });
</script>

<div class="w-full flex flex-col items-center gap-4 md:gap-6">
  {#if maxGroup === 0}
    <div class="text-center py-12 space-y-4">
      <p class="text-lg md:text-xl font-display" style="color: var(--color-secondary);">No stories yet.</p>
      <p class="text-sm md:text-base" style="color: var(--color-muted);">Position mode trains on the 10-digit groups covered by your Story Book. Add stories first.</p>
      <a href="#/book" class="inline-block min-h-[44px] md:min-h-[48px] px-6 md:px-8 text-sm md:text-base btn-retro btn-retro-primary leading-[44px] md:leading-[48px]">📖 Open the Book</a>
    </div>
  {:else}
    <div class="w-full text-center">
      <span class="font-mono text-xs md:text-sm tracking-[0.25em] uppercase" style="color: var(--color-muted);">Find the position of this block</span>
      <p class="text-2xl md:text-3xl font-mono font-bold mt-1 tracking-[0.2em]" style="color: var(--color-accent); text-shadow: 2px 2px 0 var(--color-bg-secondary);">
        {bloc.match(/.{1,2}/g)?.join(' ') ?? bloc}
      </p>
      <p class="text-sm md:text-base mt-1 font-mono" style="color: var(--color-muted);">
        Solved {score.solved} / {score.attempts} attempts
      </p>
      {#if settings.timerMode}
        <p class="text-2xl md:text-3xl font-mono font-bold mt-2" style="color: var(--color-secondary);">
          {formatTime(elapsedTime)}
        </p>
      {/if}
    </div>

    {#if errorStopped}
      <div class="flex flex-col items-center gap-4 w-full">
        <p class="font-display text-xl md:text-2xl" style="color: var(--color-danger);">GAME OVER!</p>
        <p class="text-base md:text-lg">The block was at position <span class="font-bold font-mono text-theme-accent">{revealedAnswer}</span> (digits {revealedAnswer + 1}–{revealedAnswer + 10})</p>
        <button
          on:click={reset}
          class="min-h-[44px] md:min-h-[48px] px-8 md:px-10 text-base md:text-lg btn-retro btn-retro-primary"
        >
          🔄 Restart
        </button>
      </div>
    {:else}
      <div class="w-full max-w-md flex flex-col items-center gap-3">
        <input
          bind:this={inputEl}
          bind:value={inputValue}
          on:keydown={(e) => { if (e.key === 'Enter') submit(); }}
          inputmode="numeric"
          autocomplete="off"
          spellcheck="false"
          aria-label="Position of the block in pi (0-based digit offset)"
          placeholder="position (0–{maxBookDigits - 10})"
          class="w-full min-h-[44px] md:min-h-[48px] input-retro px-3 text-center font-mono text-2xl md:text-3xl font-bold"
          style={lastResult === 'correct'
            ? 'border-color: var(--color-success); color: var(--color-success);'
            : lastResult === 'wrong'
            ? 'border-color: var(--color-danger); color: var(--color-danger); animation: shake 0.35s ease;'
            : ''}
        />
        <div class="flex gap-3 w-full">
          <button
            on:click={submit}
            class="flex-1 min-h-[44px] md:min-h-[48px] px-6 md:px-8 text-base md:text-lg btn-retro btn-retro-primary"
          >
            Validate
          </button>
          <button
            on:click={drawBlock}
            class="min-h-[44px] md:min-h-[48px] px-6 md:px-8 text-sm md:text-base btn-retro btn-retro-secondary"
          >
            New block
          </button>
        </div>
      </div>

      <div class="h-8 md:h-10 text-center">
        {#if lastResult === 'correct'}
          <p class="w-full text-center text-lg md:text-xl font-mono font-bold uppercase tracking-widest animate-pulse" style="color: var(--color-success);">✓ Correct!</p>
        {:else if lastResult === 'wrong'}
          <p class="w-full text-center text-lg md:text-xl font-mono font-bold uppercase tracking-widest" style="color: var(--color-danger);">
            ✗ Wrong! Position: <span class="font-mono">{revealedAnswer}</span> (digits {revealedAnswer + 1}–{revealedAnswer + 10})
          </p>
        {/if}
      </div>

      <div class="flex gap-3 w-full justify-center flex-wrap">
        <button
          on:click={reset}
          class="min-h-[44px] md:min-h-[48px] px-6 md:px-8 text-sm md:text-base btn-retro btn-retro-secondary"
        >
          Reset score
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
