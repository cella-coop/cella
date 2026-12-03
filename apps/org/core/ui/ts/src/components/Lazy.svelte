<script lang="ts">
  import { untrack, type Component } from 'svelte'
  import { useHydration } from '../hooks/useHydration.ts'
  import { useLazy } from '../hooks/useLazy.ts'

  // A slice's component behind `lazy`, drawn with its host's props as
  // they stand. On the server and as the browser hydrates, its module is
  // awaited where it stands, so the server renders it whole and the
  // browser hydrates it once it has come. On a page the browser draws
  // after, it is drawn at once if fetched before, and otherwise once its
  // fetch has come, the page drawn without it meanwhile: never awaited
  // there, so a page left while it is fetched holds nothing of the next
  // page's, whose effects would otherwise wait on it (`settled`). A fetch
  // that failed is thrown where it stands, as an awaited one is.
  let {
    load,
    kept,
    props,
  }: { load: () => Promise<Component<any>>; kept: () => Component<any> | undefined; props: Record<string, any> } = $props()

  const awaited = typeof window === 'undefined' || !useHydration().hydrated
  const fetched = untrack(() => (awaited ? undefined : useLazy(load, kept)))
  const Drawn = $derived(fetched?.drawn)
</script>

{#if awaited}
  {const Loaded = $derived(await load())}
  <Loaded {...props} />
{:else if Drawn}
  <Drawn {...props} />
{/if}
