import { createContext } from 'svelte'
import type { Offered } from '../../shared/models/motion.ts'
import { NewMotionState } from './NewMotionState.svelte.ts'

const [get, set, has] = createContext<NewMotionState>()

export function useNewMotion(offered: () => Offered): NewMotionState {
  if (has()) {
    return get()
  }
  return set(new NewMotionState(offered))
}
