import { createContext } from 'svelte'
import type { LoroDoc } from 'loro-crdt'
import { useDrag, useEmbedding, type Embedding } from '@cella/org-ui'
import type { Anchor } from '../models/body.ts'
import { EditorState } from './EditorState.svelte.ts'

const [get, set, has] = createContext<EditorState>()

export interface Start {
  doc: LoroDoc
  anchors?: Anchor[]
  // Whether its owner stores its embeds as Refs, which core's reference
  // index keeps: only then does its slash menu offer embeds.
  embeds?: boolean
}

// The editor's state: the one an editor put in context, which its blocks
// read; the editor itself hands its document the first time. A body whose
// owner stores no Refs draws the embeds it holds but offers none, so no
// embed is stored the index does not know.
export function useEditor(start?: () => Start): EditorState {
  if (has()) {
    return get()
  }
  if (!start) {
    throw new Error('useEditor: no editor above, and no document to start one')
  }
  const s = start()
  const socket = useEmbedding()
  const embedding: Embedding = s.embeds
    ? socket
    : {
        offered: [],
        plug: (kind) => socket.plug(kind),
        resolve: (kind, id) => socket.resolve(kind, id),
        choices: (kind) => socket.choices(kind),
        opened: (kind) => socket.opened(kind),
      }
  return set(new EditorState(s.doc, useDrag(), embedding, s.anchors, s.embeds ?? false))
}
