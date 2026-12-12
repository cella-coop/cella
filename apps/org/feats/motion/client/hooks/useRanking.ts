import { createContext } from 'svelte'
import type { Detail } from '../../shared/models/motion.ts'
import { RankingState } from './RankingState.svelte.ts'

const [get, set, has] = createContext<RankingState>()

export function useRanking(motion: () => Detail): RankingState {
  if (has()) {
    return get()
  }
  return set(new RankingState(motion))
}
