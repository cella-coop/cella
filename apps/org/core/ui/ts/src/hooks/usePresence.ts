import { createContext } from 'svelte'
import { PresenceState, type Presence } from './PresenceState.svelte.ts'

const [get, set, has] = createContext<PresenceState>()

// Who else is on a record's page, and the record read again as others
// change it: the record's page makes it, naming how it is present
// (`source`), and what it draws reads it.
export function usePresence(source: () => Presence): PresenceState {
  if (has()) {
    return get()
  }
  return set(new PresenceState(source))
}
