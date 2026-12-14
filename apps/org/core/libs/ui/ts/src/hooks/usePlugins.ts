import { createContext } from 'svelte'
import type { Plug, Plugs, Socket } from '../models/plugins.ts'

const [get, set, has] = createContext<Plugs>()

// The plugs every plugin offers, which the root's layout hands down once.
export function providePlugins(plugs: Plugs): Plugs {
  return set(plugs)
}

// The plugs filling a host's socket, in the order the root lists their
// plugins; none where nothing fills it or no root handed any down.
export function usePlugins<P extends Record<string, any>>(socket: Socket<P>): readonly Plug<P>[] {
  return has() ? ((get().get(socket) ?? []) as readonly Plug<P>[]) : []
}
