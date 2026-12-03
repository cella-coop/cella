import { createContext } from 'svelte'
import { HydrationState } from './HydrationState.ts'

const [get, set, has] = createContext<HydrationState>()

// Whether the page is hydrated: the one the root layout put in context,
// or a new one, never hydrated, where none is.
export function useHydration(): HydrationState {
  if (has()) {
    return get()
  }
  return set(new HydrationState())
}
