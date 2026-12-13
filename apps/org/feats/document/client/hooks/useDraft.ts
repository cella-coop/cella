import { createContext } from 'svelte'
import type { LoroDoc } from '@cella/org-body/models'
import type { SyncState, Where } from '@cella/org-body/app'
import type { Page } from '../../shared/models/document.ts'
import { DraftState } from './DraftState.svelte.ts'

const [get, set, has] = createContext<DraftState>()

// The one `DraftState` for the draft this page mounts: the first call
// each render makes it, over the page's own data, with `DraftLive.svelte`'s
// own `createDoc` and `liveSync`, and holds it for the save it starts.
export function useDraft(
  page: () => Page,
  createDoc: () => LoroDoc,
  liveSync: (doc: LoroDoc, at: Where) => Promise<{ sync: SyncState; stop: () => void }>,
): DraftState {
  if (has()) {
    return get()
  }
  return set(new DraftState(page, createDoc, liveSync))
}
