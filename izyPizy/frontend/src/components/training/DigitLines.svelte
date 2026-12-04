<script>
  import Loader from '../Loader.svelte';

  // digits: the already-known digit string to display
  // cursorIndex: the digit position where the pulsing cursor sits
  // scrollEl: bound by the parent so it can scroll to the bottom
  export let digits = '';
  export let cursorIndex = 0;
  export let loading = false;
  export let scrollEl = null;

  $: digitLines = (() => {
    const lines = [];
    for (let i = 0; i < digits.length; i += 10) {
      const chunk = digits.slice(i, i + 10);
      const pairs = [];
      for (let j = 0; j < chunk.length; j += 2) {
        pairs.push(chunk.slice(j, j + 2));
      }
      lines.push(pairs);
    }
    return lines;
  })();

  $: cursorLineIndex = Math.floor(cursorIndex / 10);
</script>

<div bind:this={scrollEl} class="w-full space-y-1 overflow-y-auto max-h-40 md:max-h-48 lg:max-h-56 rounded-lg px-3 py-2 md:px-4 md:py-3" style="background-color: #1A1A1A; border: 2px solid var(--color-border); box-shadow: 5px 5px 0 0 #F4A261;">
  {#if loading}
    <div class="flex items-center justify-center py-4">
      <Loader size="sm" message="Loading digits..." />
    </div>
  {:else}
    {#each digitLines as pairs, lineIdx}
      <div class="flex gap-2 md:gap-3 justify-center font-mono text-lg md:text-xl lg:text-2xl leading-tight">
        {#each pairs as pair}
          <span class="tracking-widest" style="color: #FAF3E3; opacity: 0.8;">{pair}</span>
        {/each}
        {#if lineIdx === cursorLineIndex && pairs.length < 5}
          <span class="animate-pulse" style="color: var(--color-accent);">_</span>
        {/if}
      </div>
    {/each}
    {#if digitLines.length === 0 || (digitLines.length > 0 && digitLines[digitLines.length - 1].length === 5 && cursorLineIndex >= digitLines.length)}
      <div class="flex gap-2 md:gap-3 justify-center font-mono text-lg md:text-xl lg:text-2xl leading-tight">
        <span class="animate-pulse" style="color: var(--color-accent);">_</span>
      </div>
    {/if}
  {/if}
</div>
