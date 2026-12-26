<script lang="ts">
  import { onMount } from 'svelte'
  import { afterNavigate } from '$app/navigation'
  import { page } from '$app/state'
  import { Gate, Shell, provideFlags, providePlugins, useHydration, useWrites } from '@cella/org-ui'
  import { index } from '#lib/remote/collection.remote.ts'
  import { shell } from '#lib/remote/session.remote.ts'
  import { nav, plugs } from '#lib/slices.ts'

  let { children } = $props()
  const sign = $derived(page.route.id === '/sign-in' || page.route.id === '/found')

  // The one mark that the browser has run the page's script: every
  // component below mounts, and so attaches its listeners, before this
  // root's own does, so `html[data-hydrated]` is set once every click
  // this page draws does something. The e2e scenarios wait on it after
  // each `goto` (`hydrated` in `_e2e/browser.ts`), never on the
  // server-rendered markup alone, which a click can reach before its
  // script does. It also says so to `lazy`, through the context, so a lazy
  // component the browser draws after is fetched beside the page.
  const hydration = useHydration()
  onMount(() => {
    document.documentElement.dataset.hydrated = ''
    hydration.done()
  })

  // The last write's outcome, from whichever write the page posted, until
  // the next page; its context is set before the script awaits.
  const writes = useWrites()

  // Every plugin's plugs, for a host's socket to read (`usePlugins`).
  providePlugins(plugs)
  afterNavigate(({ type }) => {
    if (type !== 'enter') {
      writes.dismiss()
    }
  })

  // The scope's change flags, from what the shell reads below, for a
  // feat's client to branch on (`useFlag`); handed down lazily, before
  // the script awaits, so a flag read reads the shell's latest.
  provideFlags(() => data.flags)

  // What the shell reads, awaited before it draws, so the server renders
  // it whole; a write that took or reached a verdict refreshes it.
  const data = $derived(await shell())

  // Named on the one state every page's writes already share, so a
  // slice that keeps a draft (a body, a drawer property) namespaces it
  // by who is signed in and which demo copy without asking the server
  // of its own; read lazily, so it always answers with `data`'s latest,
  // and reconciles every draft this origin keeps against it, now and
  // whenever it changes.
  writes.identify(
    () => data.actor?.address ?? '',
    () => data.join ?? '',
  )
</script>

<svelte:head>
  <title>{data.scope.name} · cella</title>
</svelte:head>

<!-- Signed in, the shell; before, the pages a person reaches first, the
     sign-in and an invitation's link, alone. -->
{#if data.actor}
  <Shell scope={data.scope} nav={nav(data.counts, data.waiting)} actor={data.actor} demo={data.demo} copy={data.copy} ends={data.ends} join={data.join} theme={data.theme} outcome={writes.done} source={index} drawer={data.drawer} kept={data.sections} people={data.people} circles={data.circles} lens={data.lens}>
    {@render children()}
  </Shell>
{:else}
  <Gate wide={sign} scope={data.scope} demo={data.demo} copy={data.copy} ends={data.ends} join={data.join}>
    {@render children()}
  </Gate>
{/if}
