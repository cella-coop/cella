<script lang="ts">
  import type { HTMLAttributes } from 'svelte/elements'

  // A reader's text: `Blocks`' `.text`, its runs drawn as the editor
  // keeps them, a link outermost, then bold, italic and code. The
  // editable surface, which Svelte draws no content of, is `Editable`.
  type Run = { text: string; marks?: { bold?: true | string; italic?: true | string; code?: true | string; link?: true | string } }
  let { runs, ...rest }: HTMLAttributes<HTMLDivElement> & { runs: Run[] } = $props()
</script>

{#snippet code(r: Run)}
  {#if r.marks?.code}<code>{r.text}</code>{:else}{r.text}{/if}
{/snippet}
{#snippet italic(r: Run)}
  {#if r.marks?.italic}<em>{@render code(r)}</em>{:else}{@render code(r)}{/if}
{/snippet}
{#snippet bold(r: Run)}
  {#if r.marks?.bold}<strong>{@render italic(r)}</strong>{:else}{@render italic(r)}{/if}
{/snippet}
<div class="text" {...rest}>
  {#each runs as r, i (i)}{#if typeof r.marks?.link === 'string'}<a href={r.marks.link} rel="noreferrer">{@render bold(r)}</a>{:else}{@render bold(r)}{/if}{/each}
</div>
