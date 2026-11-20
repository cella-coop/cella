import { createContext } from 'svelte'
import { OffersState } from './OffersState.svelte.ts'

const [get, set, has] = createContext<OffersState>()

// A collection's offers: a new one where a collection hands it its read's
// values and whom it asks (`ask`), as each collection's own; else the one
// in context, as its Filter and its View panel read it, or one with no one
// to ask.
export function useOffers(base?: () => Record<string, string[]>, ask?: () => (() => PromiseLike<Record<string, string[]>>) | undefined): OffersState {
  if (base) {
    return set(new OffersState(base, ask ?? (() => undefined)))
  }
  return has() ? get() : new OffersState(() => ({}), () => undefined)
}
