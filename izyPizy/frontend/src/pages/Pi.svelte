<script>
  import { onMount } from 'svelte';
  import { getAllPi } from '../lib/api.js';
  import Loader from '../components/Loader.svelte';

  let digits = '';
  let loading = true;
  let error = '';

  $: groups = digits.match(/.{1,10}/g) ?? [];

  onMount(async () => {
    try {
      digits = (await getAllPi()).digits;
    } catch (e) {
      error = e.message;
    } finally {
      loading = false;
    }
  });
</script>

<div class="w-full mx-auto px-4 py-6 md:py-8 lg:py-10 space-y-5">
  <h1 class="text-2xl md:text-3xl font-display" style="color: var(--color-secondary);">π Digits</h1>

  {#if loading}
    <Loader message="Loading pi..." />
  {:else if error}
    <p class="text-center text-red-500 py-12 text-base md:text-lg">{error}</p>
  {:else}
    <div
      class="rounded-lg border-2 shadow-retro p-3 md:p-5 flex flex-wrap gap-x-4 gap-y-2 select-all font-mono text-base md:text-lg font-bold"
      style="background-color: var(--color-dominant); border-color: var(--color-border); color: var(--color-secondary);"
    >
      {#each groups as group}
        <span>{group}</span>
      {/each}
    </div>
  {/if}
</div>
