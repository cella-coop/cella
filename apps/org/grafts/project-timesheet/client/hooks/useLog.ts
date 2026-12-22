import { createContext } from 'svelte'
import type { Time } from '../../shared/models/booking.ts'
import { LogState } from './LogState.svelte.ts'

const [get, set, has] = createContext<LogState>()

export function useLog(time: () => Time): LogState {
  if (has()) {
    return get()
  }
  return set(new LogState(time))
}
