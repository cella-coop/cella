// Invoice-project's conformance: it declares no rules and registers no
// guard, so its conformance is its events alone: a fixture log holding
// each of its domain events at every version replays through its
// upcaster chain into its evolve (core models' `replays`). Run by `cella
// test conformance invoice-project`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { replays, type Written } from '@cella/org-models'
import { evolve, upcasters, versions, type Charge, type Event } from '../shared/models/index.ts'

// Invoice-project's fixture log: each of its domain events at every
// version, from 1 to its latest, as the log wrote it.
const log: Written<Event>[] = [
  { v: 1, event: { type: 'charged', n: 1, invoice: 'in-1', project: 'pr-1' } },
  { v: 1, event: { type: 'charged', n: 2, invoice: 'in-1', project: 'pr-2' } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => evolve(m, e), new Map<string, Charge>())
  const charges = replays({ versions, upcasters, fold }, log)
  assert.deepEqual([...charges.values()], [{ invoice: 'in-1', project: 'pr-2' }])
})
