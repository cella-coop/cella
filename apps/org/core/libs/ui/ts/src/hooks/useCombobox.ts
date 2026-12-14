import { createContext } from 'svelte'
import { ComboboxState } from './ComboboxState.svelte.ts'

const [, set] = createContext<ComboboxState>()

// A combobox's own state, new for each: none is ever inside another.
export function useCombobox(): ComboboxState {
  return set(new ComboboxState())
}
