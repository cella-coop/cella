<script lang="ts">
  import { Note, type Embeds } from '@cella/org-ui'
  import { Reader } from '@cella/org-body/app'
  import { LazyState } from '../../hooks/LazyState.svelte.ts'
  import type { Page } from '../../models/document.ts'

  // The draft, the document's content: its own module imports no Loro,
  // so a document never opened downloads neither it nor the editor. The
  // server renders the draft's canon to read here, whole; once mounted
  // in the browser it fetches `DraftLive.svelte`, which holds the Loro
  // document, its live sync and the block editor, and attaches it over
  // this same reader, with no layout shift, after hydration. A
  // generated document is read, never edited, so it never fetches it.
  type Props = { data: Page; id: string; embeds?: Embeds }
  let props: Props = $props()

  const live = new LazyState<Props>(
    () => import('./DraftLive.svelte').then((m) => m.default),
    () => !props.data.generated,
  )

  // Before `DraftLive` attaches, and during SSR, the same line it shows
  // while its own sync has not yet opened: the draft's hash as the page
  // read it, and whether a saved version already matches it.
  const latest = $derived(props.data.versions[0])
  const stands = $derived(!latest ? 'never saved' : latest.hash === props.data.hash ? `v${latest.n} saved` : `changed since v${latest.n}`)
</script>

{#if props.data.generated}
  <Note
    text="Generated from the policies of {props.data.generated} at each adoption · {props.data.adopted ? `adopted as ${props.data.adopted}` : 'not adopted'} · not edited by hand"
    subtle
    end
  />
  <Reader canon={props.data.draft} label={props.data.title} embeds={props.embeds ?? {}} />
{:else if live.component}
  {const Live = $derived(live.component)}
  <Live {...props} />
{:else}
  <!-- The server's own output, and the browser's until `DraftLive`
       attaches: same markup, so nothing shifts when it does. -->
  <Note text="Draft · {stands} · edits opening" subtle end data-sync="off" data-hash={props.data.hash} data-state="opening" />
  <Reader canon={props.data.draft} label={props.data.title} embeds={props.embeds ?? {}} readonly={false} />
{/if}
