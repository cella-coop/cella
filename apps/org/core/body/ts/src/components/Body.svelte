<script lang="ts">
  import { BodyBanner, Note, type Embeds } from '@cella/org-ui'
  import Reader from './Reader.svelte'
  import { LazyState } from '../hooks/LazyState.svelte.ts'
  import type { Bodied } from '../models/body.ts'
  import type { Canon } from '../models/canonical.ts'

  // The record's body, its free-form content: every slice with a body
  // mounts this one, naming only its own collection. Its own module
  // imports no Loro: the server renders the body's canon to read here,
  // whole, so a page that never mounts a body never asks for the
  // editor or its WASM. Once mounted in the browser, it fetches
  // `Live.svelte`, which holds the Loro document, its live session and
  // the block editor, and attaches it over this same reader, with no
  // layout shift, after hydration; the reader stands until it does. A
  // personal body its subject's erasure took reads as erased, and
  // fetches no editor: there is nothing left to edit, and the vault
  // refuses any later save of it.
  type Props = { data: Bodied & { id: string; title: string }; id: string; collection: string; embeds?: Embeds }
  let props: Props = $props()

  const live = new LazyState<Props>(
    () => import('./Live.svelte').then((m) => m.default),
    () => !props.data.erased,
  )
  const canon = $derived(props.data.canon ?? ({ v: 1, blocks: [] } satisfies Canon))
</script>

{#if props.data.erased}
  <div data-body="read" data-hash="" data-state="erased">
    <Note text="Erased, by the right of the person it was about" />
  </div>
{:else if live.component}
  {const Live = $derived(live.component)}
  <Live {...props} />
{:else}
  <!-- The server's own output, and the browser's until `Live` attaches:
       same markup, so nothing shifts when it does. -->
  <BodyBanner writable={false} state="opening">
    <Note text="Opening the body" />
  </BodyBanner>
  <Reader {canon} label={props.data.title} embeds={props.embeds ?? {}} readonly={false} />
{/if}
