<script lang="ts">
  import type { Component } from 'svelte'

  // A slice's component behind `lazy`: its module fetched as it first
  // draws, awaited, so the server renders it whole and the browser
  // hydrates it once it has come, then drawn with its host's props as
  // they stand.
  let { load, props }: { load: () => Promise<Component<any>>; props: Record<string, any> } = $props()

  const Loaded = $derived(await load())
</script>

<Loaded {...props} />
