import { createContext } from 'svelte'
import type { Choice } from '../../shared/models/ballot.ts'
import { BallotState } from './BallotState.svelte.ts'

const [get, set, has] = createContext<BallotState>()

export function useBallot(choice: () => Choice | null): BallotState {
  if (has()) {
    return get()
  }
  return set(new BallotState(choice))
}
