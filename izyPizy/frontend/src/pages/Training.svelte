<script>
  import { onMount } from 'svelte';
  import { MODES, loadJSON, saveJSON } from '../lib/training.js';
  import { loadPi, loadBookCeiling } from '../lib/trainingData.js';
  import Loader from '../components/Loader.svelte';
  import TrainingDigit from '../components/training/TrainingDigit.svelte';
  import TrainingBlock from '../components/training/TrainingBlock.svelte';
  import TrainingPosition from '../components/training/TrainingPosition.svelte';

  const LS_MODE_KEY = 'izipizy_training_mode';
  const LS_SETTINGS_KEY = 'izipizy_training_settings';

  let mode = loadJSON(LS_MODE_KEY, 'digit');
  if (!MODES.some((m) => m.id === mode)) mode = 'digit';

  let pi = '';
  let maxBookDigits = 0;
  let loading = true;
  let loadError = '';

  let settingsOpen = false;
  let settings = {
    jumpEnabled: true,
    timerMode: false,
    errorMode: false
  };

  function loadSettings() {
    settings = { ...settings, ...loadJSON(LS_SETTINGS_KEY, {}) };
  }

  function saveSettings() {
    saveJSON(LS_SETTINGS_KEY, settings);
  }

  function selectMode(id) {
    mode = id;
    saveJSON(LS_MODE_KEY, id);
  }

  onMount(async () => {
    loadSettings();
    try {
      const [digits, ceiling] = await Promise.all([loadPi(), loadBookCeiling()]);
      pi = digits;
      maxBookDigits = ceiling.maxBookDigits;
    } catch (e) {
      loadError = e.message || String(e);
    } finally {
      loading = false;
    }
  });
</script>

<div class="w-full mx-auto px-4 py-4 md:py-6 lg:py-8 flex flex-col items-center gap-4 md:gap-6">
  <h1 class="text-2xl md:text-3xl font-display self-start" style="color: var(--color-secondary);">🧠 Training</h1>

  <!-- Mode selector -->
  <div class="flex gap-2 w-full justify-center flex-wrap" role="tablist" aria-label="Training mode">
    {#each MODES as m (m.id)}
      <button
        role="tab"
        aria-selected={mode === m.id}
        aria-pressed={mode === m.id}
        on:click={() => selectMode(m.id)}
        class="min-h-[44px] md:min-h-[48px] px-4 md:px-6 text-sm md:text-base btn-retro {mode === m.id ? 'btn-retro-primary' : 'btn-retro-secondary'}"
      >
        {m.label}
      </button>
    {/each}
  </div>

  {#if loading}
    <Loader message="Loading training data..." />
  {:else if loadError}
    <p class="text-center py-12 text-base md:text-lg" style="color: var(--color-danger);">{loadError}</p>
  {:else if mode === 'digit'}
    <TrainingDigit {pi} {settings} />
  {:else if mode === 'block'}
    <TrainingBlock {pi} {maxBookDigits} {settings} />
  {:else if mode === 'position'}
    <TrainingPosition {pi} {maxBookDigits} {settings} />
  {:else if mode === 'flashcards'}
    <p class="text-center py-12 text-base md:text-lg" style="color: var(--color-muted);">Flashcards mode — coming next.</p>
  {/if}

  <div class="flex gap-3 w-full justify-center flex-wrap">
    <button
      on:click={() => { settingsOpen = !settingsOpen; }}
      class="min-h-[44px] md:min-h-[48px] px-6 md:px-8 text-sm md:text-base btn-retro btn-retro-secondary"
    >
      ⚙️ Settings
    </button>
  </div>

  {#if settingsOpen}
    <div
      class="fixed inset-0 flex items-center justify-center z-50 p-4"
      style="background-color: rgba(0,0,0,0.6);"
      on:click|self={() => settingsOpen = false}
      on:keydown={(e) => { if (e.key === 'Escape') settingsOpen = false; }}
      role="dialog"
      aria-modal="true"
      tabindex="-1"
    >
      <div class="w-full max-w-md rounded-lg border-retro-thick p-6 md:p-8 shadow-retro-xl space-y-6" style="background-color: var(--color-dominant);">
        <div class="flex items-center justify-between">
          <h2 class="text-xl md:text-2xl font-display" style="color: var(--color-secondary);">Training Settings</h2>
          <button
            on:click={() => settingsOpen = false}
            class="leading-none text-2xl hover:opacity-70"
            style="color: var(--color-muted);"
          >
            ×
          </button>
        </div>

        <div class="space-y-4">
          <label class="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              bind:checked={settings.jumpEnabled}
              on:change={saveSettings}
              class="w-5 h-5"
              style="accent-color: var(--color-accent);"
            />
            <span class="text-base text-theme">Enable "Jump to" button</span>
          </label>

          <label class="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              bind:checked={settings.timerMode}
              on:change={saveSettings}
              class="w-5 h-5"
              style="accent-color: var(--color-accent);"
            />
            <span class="text-base text-theme">Timer mode (show timer & store results)</span>
          </label>

          <label class="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              bind:checked={settings.errorMode}
              on:change={saveSettings}
              class="w-5 h-5"
              style="accent-color: var(--color-accent);"
            />
            <span class="text-base text-theme">Error mode (reset on wrong answer)</span>
          </label>
        </div>

        <button
          on:click={() => settingsOpen = false}
          class="w-full min-h-[44px] md:min-h-[48px] text-base btn-retro btn-retro-primary"
        >
          Done
        </button>
      </div>
    </div>
  {/if}
</div>
