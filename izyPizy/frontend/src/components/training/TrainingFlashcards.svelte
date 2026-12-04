<script>
  import { onMount } from 'svelte';
  import { buildFlashcardDeck, shuffle, loadJSON, saveJSON } from '../../lib/training.js';
  import { loadDictionary } from '../../lib/trainingData.js';
  import Loader from '../Loader.svelte';

  const LS_FLASH_KEY = 'izipizy_flashcards';
  const LS_FLASH_SETTINGS_KEY = 'izipizy_flashcards_settings';

  let loading = true;
  let loadError = '';
  let dictionary = [];
  let deck = [];
  let index = 0;
  let revealed = false;
  let finished = false;
  /** @type {Array<{ card: { number: string, word: string, dir: string }, ok: boolean }>} */
  let sessionResults = [];

  let direction = loadJSON(LS_FLASH_SETTINGS_KEY, { direction: 'random' }).direction || 'random';
  let flashStore = loadJSON(LS_FLASH_KEY, { sessions: [], last: {} });

  $: card = deck[index];
  $: total = deck.length;
  $: okCount = sessionResults.filter((r) => r.ok).length;
  $: missedCount = sessionResults.filter((r) => !r.ok).length;
  $: question = card ? (card.dir === 'word->code' ? card.word : card.number) : '';
  $: questionLabel = card ? (card.dir === 'word->code' ? 'Word' : 'Code') : '';
  $: answer = card ? (card.dir === 'word->code' ? card.number : card.word) : '';
  $: answerLabel = card ? (card.dir === 'word->code' ? 'Code' : 'Word') : '';

  function start(dir = direction) {
    deck = shuffle(buildFlashcardDeck(dictionary, dir));
    index = 0;
    revealed = false;
    finished = false;
    sessionResults = [];
  }

  function reveal() {
    if (!finished && !revealed && deck.length > 0) revealed = true;
  }

  function assess(ok) {
    if (!revealed || finished || !card) return;
    sessionResults = [...sessionResults, { card, ok }];
    flashStore.last = { ...(flashStore.last || {}), [`${card.number}:${card.word}`]: ok };
    if (index + 1 >= deck.length) {
      finished = true;
      const sessions = [
        ...(flashStore.sessions || []),
        { date: new Date().toISOString(), total: deck.length, ok: sessionResults.filter((r) => r.ok).length }
      ];
      flashStore.sessions = sessions.slice(-20);
    }
    saveJSON(LS_FLASH_KEY, flashStore);
    if (!finished) {
      index += 1;
      revealed = false;
    }
  }

  function skip() {
    if (!revealed || finished) return;
    if (index + 1 >= deck.length) {
      finished = true;
      return;
    }
    index += 1;
    revealed = false;
  }

  function replayMissed() {
    deck = shuffle(sessionResults.filter((r) => !r.ok).map((r) => r.card));
    index = 0;
    revealed = false;
    finished = false;
    sessionResults = [];
  }

  function setDirection(d) {
    direction = d;
    saveJSON(LS_FLASH_SETTINGS_KEY, { direction: d });
    start(d);
  }

  function onKey(e) {
    if (loading || deck.length === 0 || finished) return;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (revealed) skip();
      else reveal();
    } else if (e.key === '1') {
      assess(false);
    } else if (e.key === '2') {
      assess(true);
    }
  }

  onMount(() => {
    window.addEventListener('keydown', onKey);
    (async () => {
      try {
        dictionary = await loadDictionary();
        start(direction);
      } catch (e) {
        loadError = e.message || String(e);
      } finally {
        loading = false;
      }
    })();
    return () => window.removeEventListener('keydown', onKey);
  });
</script>

<div class="w-full flex flex-col items-center gap-4 md:gap-6">
  {#if loading}
    <Loader message="Loading dictionary..." />
  {:else if loadError}
    <p class="text-center py-12 text-base md:text-lg" style="color: var(--color-danger);">{loadError}</p>
  {:else if total === 0}
    <div class="text-center py-12 space-y-4">
      <p class="text-lg md:text-xl font-display" style="color: var(--color-secondary);">No words yet.</p>
      <p class="text-sm md:text-base" style="color: var(--color-muted);">Flashcards train on your personal dictionary. Add words first.</p>
      <a href="#/dictionary" class="inline-block min-h-[44px] md:min-h-[48px] px-6 md:px-8 text-sm md:text-base btn-retro btn-retro-primary leading-[44px] md:leading-[48px]">📖 Open the Dictionary</a>
    </div>
  {:else if finished}
    <div class="w-full max-w-md rounded-lg border-2 p-6 md:p-8 shadow-retro space-y-4 text-center" style="border-color: var(--color-accent); background-color: var(--color-surface);">
      <p class="text-2xl md:text-3xl font-display" style="color: var(--color-secondary);">Session complete!</p>
      <p class="text-5xl md:text-6xl font-display" style="color: var(--color-accent); text-shadow: 3px 3px 0 var(--color-bg-secondary);">
        {okCount}<span class="text-2xl md:text-3xl" style="color: var(--color-muted);"> / {total}</span>
      </p>
      <p class="font-mono text-lg" style="color: var(--color-secondary);">{Math.round((okCount / total) * 100)}% knew it</p>
      <div class="flex gap-3 justify-center flex-wrap pt-2">
        <button
          on:click={() => start(direction)}
          class="min-h-[44px] md:min-h-[48px] px-6 md:px-8 text-sm md:text-base btn-retro btn-retro-primary"
        >
          🔀 Replay all
        </button>
        {#if missedCount > 0}
          <button
            on:click={replayMissed}
            class="min-h-[44px] md:min-h-[48px] px-6 md:px-8 text-sm md:text-base btn-retro btn-retro-mustard"
          >
            Replay missed ({missedCount})
          </button>
        {/if}
      </div>
    </div>
  {:else}
    <div class="w-full flex flex-col items-center gap-3">
      <div class="flex gap-2 justify-center flex-wrap" role="group" aria-label="Direction">
        {#each [['random', 'Aléatoire'], ['word->code', 'Word → Code'], ['code->word', 'Code → Word']] as opt (opt[0])}
          <button
            on:click={() => setDirection(opt[0])}
            aria-pressed={direction === opt[0]}
            class="min-h-[44px] px-4 md:px-5 text-sm md:text-base btn-retro {direction === opt[0] ? 'btn-retro-primary' : 'btn-retro-secondary'}"
          >
            {opt[1]}
          </button>
        {/each}
      </div>
      <p class="font-mono text-sm" style="color: var(--color-muted);">Card {index + 1} / {total}</p>
      <p class="font-mono text-xs" style="color: var(--color-muted);">Space: reveal, then again to skip</p>
    </div>

    <div
      class="w-full max-w-md rounded-lg border-retro-thick p-8 md:p-10 shadow-retro-xl text-center space-y-4"
      style="background-color: var(--color-dominant); border-color: {revealed ? 'var(--color-accent)' : 'var(--color-border)'};"
    >
      <p class="font-mono text-xs md:text-sm uppercase tracking-[0.25em]" style="color: var(--color-muted);">{questionLabel}</p>
      <p class="text-4xl md:text-5xl font-display break-words" style="color: var(--color-secondary);">{question}</p>
      {#if revealed}
        <div class="pt-2 border-t-2" style="border-color: var(--color-border-muted);">
          <p class="font-mono text-xs md:text-sm uppercase tracking-[0.25em]" style="color: var(--color-muted);">{answerLabel}</p>
          <p class="text-4xl md:text-5xl font-mono font-bold" style="color: var(--color-accent);">{answer}</p>
        </div>
      {/if}
    </div>

    {#if !revealed}
      <button
        on:click={reveal}
        class="min-h-[44px] md:min-h-[48px] px-8 md:px-10 text-base md:text-lg btn-retro btn-retro-primary w-full max-w-md"
      >
        Reveal (Space)
      </button>
    {:else}
      <div class="flex gap-3 w-full max-w-md">
        <button
          on:click={() => assess(false)}
          class="flex-1 min-h-[44px] md:min-h-[48px] px-6 text-base md:text-lg btn-retro btn-retro-secondary"
          style="border-color: var(--color-danger); color: var(--color-danger);"
        >
          ✗ I didn't know (1)
        </button>
        <button
          on:click={() => assess(true)}
          class="flex-1 min-h-[44px] md:min-h-[48px] px-6 text-base md:text-lg btn-retro btn-retro-secondary"
          style="border-color: var(--color-success); color: var(--color-success);"
        >
          ✓ I knew it (2)
        </button>
      </div>
    {/if}
  {/if}
</div>
