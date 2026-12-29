import { refusal } from '@cella/org-db'
import { decide, words, type Declared } from '@cella/org-models'
import { algs, fits, type Alg } from '../../shared/models/device.ts'
import { events, evolve, type Entry, type Evolved, type Hosted } from '../../shared/models/evolve.ts'
import { rules } from '../../shared/models/rules.ts'

// Each of person's handlers is a load, a decide, an evolve and an append
// (architecture/code.md, "Handlers"); the guards and the keyring still judge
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

// The algorithm an enrolment names its key in, `ed25519` or `p256`; one
// naming none, or another, refused before anything is written.
export function algorithm(alg: unknown): Alg {
  if (alg === undefined || alg === null || alg === '') {
    throw refusal('an enrolment names its key\'s algorithm, ed25519 or p256, and this one names none', 'Enrol the key with the algorithm the device made it in.')
  }
  if (!algs.includes(alg as Alg)) {
    throw refusal(`a device's algorithm is ed25519 or p256, not ${String(alg)}`, 'Enrol the key with the algorithm the device made it in.')
  }
  return alg as Alg
}

// A device key as a write names it, in hex, lower case, as the keyring
// reads it, a key of the algorithm its enrolment names: 32 bytes of Ed25519,
// or a P-256 point compressed in 33, its first byte 2 or 3; anything else
// refused before it is written.
export function keyed(key: string, alg: Alg): string {
  const k = String(key ?? '').toLowerCase()
  if (!fits(alg, k)) {
    throw refusal(
      alg === 'p256' ? 'a P-256 device key is its point compressed in 33 bytes, in hex' : 'an Ed25519 device key is 32 bytes, in hex',
      'Enrol the public key the device made, with the algorithm it made it in.',
    )
  }
  return k
}

// A key as a refusal names it, as the guards do: its first 16
// characters, or none.
export const short = (key: string | null | undefined) => (key === null || key === undefined ? null : String(key).slice(0, 16))
