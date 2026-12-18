// Project-task's conformance: it declares no rules and registers no
// guard, so it says no words of its own that could drift from a rule's
// (core db's `unsaid`), and its conformance is otherwise its events: a
// fixture log holding each of its domain events at every version replays
// through its upcaster chain into its evolve (core models' `replays`).
// Run by `cella
// test conformance project-task`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { unsaid } from '@cella/org-db'
import { replays, type Written } from '@cella/org-models'
import { evolve, upcasters, versions, type Event, type Filing } from '../shared/models/index.ts'

const dir = new URL('../server/drivers/pg/', import.meta.url)
const sql = readdirSync(dir)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(new URL(f, dir), 'utf8'))
  .join('\n')

test('it registers no guard, so no refusal of its own says words but a rule\'s', () => {
  assert.doesNotMatch(sql, /INSERT INTO cella\.guard\b/)
  assert.deepEqual(unsaid(sql, [], []), [])
})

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
