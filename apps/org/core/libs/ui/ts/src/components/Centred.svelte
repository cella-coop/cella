<script lang="ts">
  import type { Snippet } from 'svelte'
  import { pending } from '../attachments/pending.ts'

  // A page's one column, as wide as a body's text and its panels, centred
  // in the content, the space either side split evenly; it spaces what it
  // holds as the content spaces its blocks, and sets the inset its
  // content starts at. A record's page and a settings page alike; one
  // listing a collection takes the content's width (`wide`). What lies over
  // it, as the others' pointers on a record (`Pointers`), is placed in it.
  // While what it draws is a write's prediction not yet read back
  // (`unconfirmed`), it is pending past 100 ms and moves past 400 ms.
  let { wide = false, unconfirmed = false, children }: { wide?: boolean; unconfirmed?: boolean; children: Snippet } = $props()
  // A boolean derived once, so its pacing restarts only as it turns.
  const predicted = $derived(unconfirmed)
</script>

<div class="column" class:wide data-unconfirmed={predicted || undefined} {@attach pending(predicted)}>{@render children()}</div>

<style>
  .column {
    position: relative;
    --inset: var(--space-4);
    display: grid;
    align-content: start;
    gap: var(--space-4);
    width: 100%;
    max-width: 48rem;
    margin-inline: auto;
    min-width: 0;
  }
  .column > :global(*) {
    min-width: 0;
  }
  .wide {
    max-width: none;
  }
  /* A prediction not yet read back, past 100 ms, in the pending tone;
     past 400 ms it breathes, unless the reader prefers reduced motion. */
  .column:global([aria-busy='true']) {
    opacity: 0.7;
  }
  @media (prefers-reduced-motion: no-preference) {
    .column:global([data-moving]) {
      animation: pending 1.2s ease-in-out infinite;
    }
  }
  @keyframes pending {
    50% {
      opacity: 0.4;
    }
  }
</style>
