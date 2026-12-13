import { onMount, untrack } from 'svelte'
import { b64, type LoroDoc } from '@cella/org-body/models'
import type { SyncState, Where } from '@cella/org-body/app'
import { useWrites } from '@cella/org-ui'
import type { Page } from '../../shared/models/document.ts'

// A document's draft in the browser: a Loro document made from the page's
// snapshot as the draft mounts, kept live by its sync until it unmounts.
// The server renders the draft as a reader; the editor takes over once
// the browser holds the document. When a write refreshes the page, its
// snapshot is merged in, which Loro does without changing what is
// already there. `createDoc` and `liveSync` are `DraftLive.svelte`'s own
// imports, passed in rather than imported here, so this module carries
// no edge of its own into Loro: only the one dynamic import reaches it.
export class DraftState {
  readonly #page: () => Page
  // The one document this instance is for, taken once at construction:
  // its doc and its sync are this document's alone, so a caller kept
  // across a navigation it should not survive (a missing `{#key}`, say)
  // still never merges another document's draft into this one's.
  readonly #id: string
  doc: LoroDoc | null = $state.raw(null)
  sync: SyncState | null = $state.raw(null)

  constructor(
    page: () => Page,
    createDoc: () => LoroDoc,
    liveSync: (doc: LoroDoc, at: Where) => Promise<{ sync: SyncState; stop: () => void }>,
  ) {
    this.#page = page
    this.#id = page().id
    const id = this.#id
    // Its edits are the document's `edit` write, sent for its item.
    const writes = useWrites()
    onMount(() => {
      let current = true
      const doc = createDoc()
      doc.import(b64.decode(this.#page().snapshot))
      this.doc = doc
      const at = () => `/documents/${encodeURIComponent(id)}`
      let stop: (() => void) | undefined
      liveSync(doc, { live: () => `${at()}/live`, edit: (fields) => writes.send('edit', fields, id, 'documents') }).then((started) => {
        // The draft unmounted (or remounted on another document) before
        // its sync opened: stop it unstarted, never hold this one's.
        if (!current) {
          started.stop()
          return
        }
        stop = started.stop
        this.sync = started.sync
      })
      return () => {
        current = false
        stop?.()
        this.doc = null
        this.sync = null
      }
    })
    $effect(() => {
      const current = this.#page()
      // Never this document's own: a page that runs ahead of this
      // instance's document while the next one reads is not imported.
      if (current.id !== id) {
        return
      }
      untrack(() => this.doc)?.import(b64.decode(current.snapshot))
    })
  }
}
