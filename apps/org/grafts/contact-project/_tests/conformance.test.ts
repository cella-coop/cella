// Contact-project's conformance: it declares no rules and registers no
// guard, so its conformance is its events alone: a fixture log holding
// each of its domain events at every version replays through its
// upcaster chain into its evolve (core models' `replays`). Run by `cella
// test conformance contact-project`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { replays, type Written } from '@cella/org-models'
import { evolve, upcasters, versions, type Commission, type Event } from '../shared/models/index.ts'

// Contact-project's fixture log: each of its domain events at every
// version, from 1 to its latest, as the log wrote it.
const log: Written<Event>[] = [
  { v: 1, event: { type: 'commissioned', n: 1, project: 'pr-1', contact: 'co-1' } },
  { v: 1, event: { type: 'commissioned', n: 2, project: 'pr-1', contact: 'co-2' } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => evolve(m, e), new Map<string, Commission>())
  const commissions = replays({ versions, upcasters, fold }, log)
  assert.deepEqual([...commissions.values()], [{ project: 'pr-1', contact: 'co-2' }])
})
