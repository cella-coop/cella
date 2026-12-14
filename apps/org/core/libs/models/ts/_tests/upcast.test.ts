// An event's chain of upcasters: an event written at an old version run
// step by step to the latest, and a chain that cannot be run refused; and
// a fixture log replayed through a slice's chain into its evolve.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { replays, upcast, type Chain, type Upcasters, type Versions, type Written } from '../src/index.ts'

type Event =
  | { type: 'claimed'; amount: number; currency: string; note: string | null }
  | { type: 'paid'; claim: string }

const versions = { claimed: 3, paid: 1 } as const satisfies Versions<Event>
const upcasters = {
  claimed: [
    (e) => ({ ...e, currency: 'EUR' }),
    (e) => ({ ...e, note: null }),
  ],
} satisfies Upcasters<Event>

test('an event at v1 runs through each step to the latest', () => {
  assert.deepEqual(upcast(versions, upcasters, { type: 'claimed', amount: 5 }, 1), { type: 'claimed', amount: 5, currency: 'EUR', note: null })
})

test('an event at v2 runs only the steps after it', () => {
  assert.deepEqual(upcast(versions, upcasters, { type: 'claimed', amount: 5, currency: 'SEK' }, 2), { type: 'claimed', amount: 5, currency: 'SEK', note: null })
})

test('an event at the latest is unchanged', () => {
  assert.deepEqual(upcast(versions, upcasters, { type: 'paid', claim: 'c1' }, 1), { type: 'paid', claim: 'c1' })
})

test('a step missing is refused, naming it', () => {
  assert.throws(() => upcast(versions, { claimed: [upcasters.claimed[0]] }, { type: 'claimed', amount: 5 }, 1), /claimed has no step from version 2 to 3/)
})

test('a version past the latest is refused', () => {
  assert.throws(() => upcast(versions, upcasters, { type: 'paid', claim: 'c1' }, 2), /paid was written at version 2, but its latest is 1/)
  assert.throws(() => upcast(versions, upcasters, { type: 'paid', claim: 'c1' }, 0), /written at version 0/)
})

// A claim's total, folded from its events: refused where one has no
// amount, or is paid before it is claimed.
const fold = (events: readonly Event[]) => {
  const totals = new Map<string, number>()
  events.forEach((e, i) => {
    if (e.type === 'claimed') {
      if (typeof e.amount !== 'number') {
        throw new Error(`claim c${i + 1} has no amount`)
      }
      totals.set(`c${i + 1}`, e.amount)
    } else if (!totals.has(e.claim)) {
      throw new Error(`${e.claim} is paid, but no claim made it`)
    } else {
      totals.delete(e.claim)
    }
  })
  return totals
}
const chain: Chain<Event, Map<string, number>> = { versions, upcasters, fold }
const log: Written<Event>[] = [
  { v: 1, event: { type: 'claimed', amount: 5 } },
  { v: 2, event: { type: 'claimed', amount: 7, currency: 'SEK' } },
  { v: 3, event: { type: 'claimed', amount: 9, currency: 'EUR', note: 'taxi' } },
  { v: 1, event: { type: 'paid', claim: 'c1' } },
]

test('a fixture log holding each event at every version replays into evolve', () => {
  assert.deepEqual(replays(chain, log), new Map([['c2', 7], ['c3', 9]]))
})

test('a fixture log leaving out an event at some version is refused, naming each', () => {
  assert.throws(() => replays(chain, log.slice(1, 3)), /holds no claimed at v1, paid at v1:/)
})

test('an event its slice declares no version of is refused', () => {
  assert.throws(() => replays(chain, [...log, { v: 1, event: { type: 'voided' } as unknown as Written<Event>['event'] }]), /event 5 of the fixture log is voided, of which its slice declares no version/)
})

test('a broken chain is refused, naming the event', () => {
  assert.throws(() => replays({ ...chain, upcasters: { claimed: [upcasters.claimed[0]] } }, log), /event 1 of the fixture log, claimed at v1, does not upcast: .*claimed has no step from version 2 to 3/)
})

test('an old version that no longer folds is refused', () => {
  assert.throws(() => replays({ ...chain, upcasters: { claimed: [(e) => e, ({ amount: _, ...e }) => e] } }, log), /no longer folds/)
})
