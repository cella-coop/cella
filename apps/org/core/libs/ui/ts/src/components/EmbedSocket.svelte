<script lang="ts">
  import type { Snippet } from 'svelte'
  import { setEmbedding } from '../hooks/useEmbedding.ts'
  import type { Reads } from '../hooks/EmbedState.svelte.ts'
  import type { EmbedPlug, Resolved } from '../models/view.ts'

  // Core's embed socket around a record's page: every body below draws its
  // embeds through it, from the Refs the server resolved with the page.
  let { plugs, given, reads, children }: { plugs: Record<string, EmbedPlug>; given: Record<string, Resolved>; reads: Reads; children: Snippet } = $props()
  setEmbedding(
    () => plugs,
    () => given,
    { resolve: (kind, id) => reads.resolve(kind, id), choices: (kind, again) => reads.choices(kind, again) },
  )
</script>

{@render children()}
