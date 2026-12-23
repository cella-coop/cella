import { createContext } from 'svelte'
import { FoundState, type Generated, type Offered } from './FoundState.svelte.ts'
import { useWrites } from './useWrites.ts'

const [get, set, has] = createContext<FoundState>()

export function useFound(
  scope: () => string,
  offered: () => Offered,
  load: (p: { form: string; kind: string; size: string; books: string }) => Promise<Generated>,
): FoundState {
  if (has()) {
    return get()
  }
  return set(new FoundState(scope, offered, load, useWrites()))
}
