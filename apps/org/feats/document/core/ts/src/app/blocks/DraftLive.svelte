<script lang="ts">
  import { Note, type Embeds } from '@cella/org-ui'
  import { Reader, editor, liveSync } from '@cella/org-body/app'
  import { createDoc, type Anchor, type LoroDoc } from '@cella/org-body/models'
  import { LazyState } from '../../hooks/LazyState.svelte.ts'
  import type { Page } from '../../models/document.ts'
  import { useDraft } from '../../hooks/useDraft.ts'

  // The draft, live: every member with the document open sees the
  // others' edits as they settle, through the Loro document this holds.
  // The editor takes it over once the browser holds it, and this fetches
  // it the same way `Body.svelte` fetches its own `Live.svelte`: Loro and
  // the editor reach no page that never mounts a draft. Over it, where
  // the draft stands: the version it still is, or changed since the
  // last one, and whether this member's edits are saved, as one quiet
  // line at the top right. Loaded only by `Draft.svelte`, once mounted. A
  // generated document is read, never edited: it changes only as its
  // circle's policies do, so it never loads this at all.
  let { data, embeds = {} }: { data: Page; id: string; embeds?: Embeds } = $props()

  type EditorProps = { doc: LoroDoc; name: string; anchors?: Anchor[]; embeds?: Embeds }
  const editorLazy = new LazyState<EditorProps>(editor)

  const draft = useDraft(() => data, createDoc, liveSync)
  const anchors = $derived(data.comments.filter((c) => !c.resolved && c.anchor).map((c) => c.anchor!))
  const hash = $derived(draft.sync?.hash ?? data.hash)
  const latest = $derived(data.versions[0])
  const stands = $derived(!latest ? 'never saved' : latest.hash === hash ? `v${latest.n} saved` : `changed since v${latest.n}`)
  const state = $derived.by(() => {
    const s = draft.sync
    if (!s) {
      return 'opening'
    }
    if (s.problem) {
      return `not saved: ${s.problem}`
    }
    if (!s.online) {
      return s.waiting ? 'offline, edits wait' : 'offline'
    }
    return s.waiting ? 'saving' : 'saved'
  })
</script>
{#if data.generated}
  <Note text="Generated from the policies of {data.generated} at each adoption · {data.adopted ? `adopted as ${data.adopted}` : 'not adopted'} · not edited by hand" subtle end />
  <Reader canon={data.draft} label={data.title} {embeds} />
{:else}
  <Note text="Draft · {stands} · edits {state}" subtle end data-sync={draft.sync?.online ? 'live' : 'off'} data-hash={hash} data-state={state} />
  {#if draft.doc && editorLazy.component}
    {const Editor = $derived(editorLazy.component)}
    <Editor doc={draft.doc} name={data.title} {anchors} {embeds} />
  {:else}
    <Reader canon={data.draft} label={data.title} {embeds} readonly={false} />
  {/if}
{/if}
