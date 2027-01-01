<script lang="ts">
  import { browser } from '$app/env'
  import { Failed, Found, Skeleton, useWrites } from '@cella/org-ui'
  import { founding, template } from '#lib/remote/founding.remote.ts'
  import { onFound } from '#lib/writes.ts'

  // Its one write, the founding, is the page's.
  useWrites().serve(() => onFound())
  // What the page offers, and the scope, started at once.
  const offered = founding()
</script>

{#snippet loading()}
  <Skeleton title="Found an organization" />
{/snippet}

<svelte:boundary pending={browser ? loading : undefined}>
  {#snippet failed(error)}
    <Failed {error} />
  {/snippet}
  {const o = $derived(await offered)}
  {#if !o.offers}
    <Failed error={{ status: 404, message: 'This server founds no org from a page: its host founds it.' }} />
  {:else}
    <Found scope={o.scope} offered={o} load={(p) => template(p)} />
  {/if}
</svelte:boundary>
