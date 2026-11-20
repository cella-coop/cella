<script lang="ts">
  import { parts } from '../models/wording.ts'

  // A policy's legal wording as it reads, each value marked in it a
  // chip of its own in the sentence: a role and a power in plain words,
  // an amount as money, a day as a date, any other as written; its mark,
  // `{name: value}`, the chip's title, for whoever drafts the next one.
  // `label` leads it, as an action's argument names its field.
  let { legal, label }: { legal: string; label?: string } = $props()

  const all = $derived(parts(legal))
</script>

<p class="wording">
  {#if label}<span class="label">{label}:</span>{' '}{/if}
  {#each all as p, i (i)}
    {#if 'name' in p}
      <span class="mark" data-type={p.type} data-name={p.name} title="{'{'}{p.name}: {p.literal}{'}'}">{p.shown}</span>
    {:else}
      {p.text}
    {/if}
  {/each}
</p>

<style>
  .wording {
    margin: 0;
    font-size: var(--text-sm);
    line-height: 1.7;
    color: var(--text);
    padding-inline: var(--inset, var(--space-3));
  }
  .label {
    color: var(--text-muted);
  }
  .mark {
    display: inline-block;
    padding: 0 0.3em;
    border-radius: var(--radius-control);
    background: var(--accent-soft);
    color: var(--accent-text);
    font-weight: 500;
    line-height: 1.45;
    white-space: nowrap;
  }
</style>
