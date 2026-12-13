// Core body's client side, which every slice that keeps a body mounts:
// one `Body`, over its collection and its page's data, drawing the
// block editor over a Loro document, the draft's live sync, a record's
// body kept live over its session and saved by this browser, and a
// canonical form read, not edited; and a record's threads, each drawn,
// with the box that posts a comment and its mention picker, through the
// writes the feat names. `Body` fetches its own live session and the
// editor itself, by its own `./components/Live.svelte`, never statically,
// so this barrel exports no binding of `useBody`, `BodyState` or
// `LiveState`: each is this package's own, reached only from inside it,
// and never through here. A static re-export here, even one nothing in
// this file's own eager readers uses by name, still gives the bundler an
// edge from this facade (loaded by every slice that mounts a `Body`) to
// what it names, and Loro with it: `Editor` and `SyncState`, named below,
// are reached only inside `editor`'s and `liveSync`'s own `import()`,
// never by one, so `DraftLive.svelte`, the one slice outside this
// package that needs them, fetches each the same way `Body` fetches its
// own `Live.svelte`.
// `Body` is fetched as a page first draws it (`lazy`), so a route that
// draws no body never loads it, nor the reader under it.
export const Body = lazy(() => import('../components/Body.svelte'))
export { default as Reader } from '../components/Reader.svelte'
export { default as Thread } from '../components/Thread.svelte'
export { default as Threads } from '../components/Threads.svelte'
export type { SyncState, Where } from '../hooks/SyncState.svelte.ts'

import type { Component } from 'svelte'
import { lazy } from '@cella/org-ui'
import type { Anchor, LoroDoc } from '../models/body.ts'
import type { SyncState as Sync, Where } from '../hooks/SyncState.svelte.ts'

type EditorProps = { doc: LoroDoc; name: string; anchors?: Anchor[]; embeds?: boolean }

// The block editor's component, fetched only once `DraftLive.svelte` (or
// a like slice) is already mounted, so it and the Loro it carries never
// reach a page that has not, the same way `Body` fetches its own
// `Live.svelte`.
export function editor(): Promise<Component<EditorProps>> {
  return import('../components/Editor.svelte').then((m) => m.default)
}

// A draft's live sync, started: `DraftLive.svelte`'s own way to one,
// fetched only once it is already mounted, so `SyncState` and the Loro
// it carries never reach a page that has not. Returns the sync and the
// way to stop it, as `SyncState.start()` itself does.
export function liveSync(doc: LoroDoc, at: Where): Promise<{ sync: Sync; stop: () => void }> {
  return import('../hooks/SyncState.svelte.ts').then(({ SyncState }) => {
    const sync = new SyncState(doc, at)
    return { sync, stop: sync.start() }
  })
}
