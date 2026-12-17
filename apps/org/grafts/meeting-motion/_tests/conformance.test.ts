// Meeting-motion's conformance: it registers no guard and declares no
// rule, so a fixture log holding each of its domain events at every
// version replays through its upcaster chain into its evolve (core
// models' `replays`). Run by `cella test conformance meeting-motion`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { replays, type Written } from '@cella/org-models'
import { evolve, upcasters, versions, type Event, type Tabling } from '../shared/models/index.ts'

// Meeting-motion's fixture log: each of its domain events at every
// version, from 1 to its latest, as the log wrote it; one motion tabled
// at two meetings.
const log: Written<Event>[] = [
  { v: 1, event: { type: 'tabled', n: 1, item: 41, meeting: 'coord-2026-10-12', motion: 'm-2026-011' } },
  { v: 1, event: { type: 'tabled', n: 2, item: 57, meeting: 'ag-2026-10-31', motion: 'm-2026-011' } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => evolve(m, e), new Map<number, Tabling>())
  const tabled = replays({ versions, upcasters, fold }, log)
  assert.deepEqual([...tabled.values()], [
    { item: 41, meeting: 'coord-2026-10-12', motion: 'm-2026-011' },
    { item: 57, meeting: 'ag-2026-10-31', motion: 'm-2026-011' },
  ])
})
