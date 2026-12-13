<script lang="ts">
  import type { Snippet } from 'svelte'

  // A `CaretMenu` item's label (`children`) and, pushed to its end, its
  // hint (`Floating`'s own `.hint`): the body's slash menu, what it
  // draws for each kind, and a comment's `@` or `[[` suggestion, a
  // mention or a link's title. Named apart from `models/rich.ts`'s own
  // `Suggestion` type.
  let { hint, children }: { hint?: string | null; children: Snippet } = $props()
</script>

<span>{@render children()}</span>
{#if hint}<span class="hint">{hint}</span>{/if}
