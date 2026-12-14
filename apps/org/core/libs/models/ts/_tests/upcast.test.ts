// An event's chain of upcasters: an event written at an old version run
// step by step to the latest, and a chain that cannot be run refused.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { upcast, type Upcasters, type Versions } from '../src/index.ts'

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
