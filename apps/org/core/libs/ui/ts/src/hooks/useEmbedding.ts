import { createContext } from 'svelte'
import type { Embedding, EmbedPlug, Resolved } from '../models/view.ts'
import { EmbedState, type Reads } from './EmbedState.svelte.ts'

const [get, set, has] = createContext<Embedding>()

// No socket: a body drawn where the shell set none offers no embed, and
// draws each it holds as unavailable.
const none: Embedding = { offered: [], plug: () => undefined, resolve: () => undefined, choices: () => [], opened: () => {} }

// Core's embed socket, as the web shell set it for the page's bodies.
export function useEmbedding(): Embedding {
  return has() ? get() : none
}

// Sets the embed socket for what is drawn below: the feats' plugs, by
// kind, the Refs the server resolved with the page, and how the shell
// reads one picked since.
export function setEmbedding(plugs: () => Record<string, EmbedPlug>, given: () => Record<string, Resolved>, reads: Reads): Embedding {
  return set(new EmbedState(plugs, given, reads))
}
