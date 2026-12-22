import { createContext } from 'svelte'

// Each change flag the build declares, `<feat>.<name>`, and whether this
// scope turned it on, as the shell reads them.
export type Flags = Readonly<Record<string, boolean>>

const [get, set, has] = createContext<() => Flags>()

// The scope's change flags, which the root's layout hands down once,
// read lazily so a page always sees the shell's latest.
export function provideFlags(flags: () => Flags): () => Flags {
  return set(flags)
}

// Whether this scope turned on a change flag of `feat`, one its
// `feat.toml` declares (`flags`): a feat's client branches on it while
// the change behind it is not yet whole. A flag the scope does not hold
// throws, never reads as off, as the server's `flagged` refuses it; with
// no root handing flags down, as in a component's own test, every flag
// reads off.
export function useFlag(feat: string, name: string): () => boolean {
  const flags = has() ? get() : null
  return () => {
    if (!flags) {
      return false
    }
    const on = flags()[`${feat}.${name}`]
    if (on === undefined) {
      throw new Error(`no flag ${name} of ${feat}: declare it in its feat.toml, flags = ["${name}"], and run cella migrate`)
    }
    return on
  }
}
