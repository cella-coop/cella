import { refusal } from '@cella/org-db'
import { decide, words, type Declared } from '@cella/org-models'
import { events, evolve, type Entry, type Evolved, type Hosted } from '../../shared/models/evolve.ts'
import { rules } from '../../shared/models/rules.ts'

// Each of person's handlers is a load, a decide, an evolve and an append
// (architecture.md, "Handlers"); the guards and the keyring still judge
// the write as the notary settles it, the authority.

// A personal value as the notary commits to it as it settles; evolve
// reads only that it is there.
export const pending = (v: unknown) => (v === null || v === undefined ? null : { $commit: '' })

// The state evolve leaves of the command read as the domain events its
// entry will be, by the actor on the verdict date, on what was loaded; a
// feat's write it runs inside read by `hosted`. Its refusal is a write's,
// in evolve's words.
export function evolved(s: Evolved, entry: Omit<Entry, 'n'>, hosted?: Hosted): Evolved {
  try {
    return events({ n: 0, ...entry }, () => hosted ?? null).reduce(evolve, s)
  } catch (err) {
    throw refusal((err as Error).message.replace(/^person: entry 0 /, ''))
  }
}

// A refusal in a rule's words, its reason and its fix, each `{field}`
// the value `state` holds, as its guard says them.
export function refusing(rule: Declared, state: Parameters<typeof decide>[2]): Error {
  const { reason, fix } = words(rule, state)
  return refusal(reason, fix)
}

// Judges what evolve left by person's rules, so a write they refuse is
// refused before anything is written, in the rule's words.
export function decided(op: string, state: Parameters<typeof decide>[2]): void {
  const refused = decide(rules, op, state)
  if (refused) {
    throw refusing(refused, state)
  }
}

// A device key as a write names it: 32 bytes in hex, lower case, as the
// keyring reads it; anything else refused before it is written.
export function keyed(key: string): string {
  const k = String(key ?? '').toLowerCase()
  if (!/^[0-9a-f]{64}$/.test(k)) {
    throw refusal('a device key is 32 bytes in hex', 'Enrol the public key the device made.')
  }
  return k
}

// A key as a refusal names it, as the guards do: its first 16
// characters, or none.
export const short = (key: string | null | undefined) => (key === null || key === undefined ? null : String(key).slice(0, 16))
