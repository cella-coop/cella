// Project-task's conformance: it declares no rules and registers no
// guard, so its conformance is its events alone: a fixture log holding
// each of its domain events at every version replays through its
// upcaster chain into its evolve (core models' `replays`). Run by `cella
// test conformance project-task`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { replays, type Written } from '@cella/org-models'
import { evolve, upcasters, versions, type Event, type Filing } from '../shared/models/index.ts'

// Project-task's fixture log: each of its domain events at every
// version, from 1 to its latest, as the log wrote it.
const log: Written<Event>[] = [
  { v: 1, event: { type: 'filed', n: 1, task: 'ta-1', project: 'pr-1', milestone: 1 } },
  { v: 1, event: { type: 'filed', n: 2, task: 'ta-1', project: 'pr-2', milestone: null } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => evolve(m, e), new Map<string, Filing>())
  const filings = replays({ versions, upcasters, fold }, log)
  assert.deepEqual([...filings.values()], [{ task: 'ta-1', project: 'pr-2', milestone: null }])
})
