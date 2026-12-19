// Contact-invoice's conformance: it declares no rules and registers no
// guard, so no refusal of its says words of its own (core db's
// `unsaid`), and a fixture log holding each of its domain events at
// every version replays through its upcaster chain into its evolve (core
// models' `replays`). Run by `cella test conformance contact-invoice`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { unsaid } from '@cella/org-db'
import { replays, type Written } from '@cella/org-models'
import { evolve, upcasters, versions, type Billing, type Event } from '../shared/models/index.ts'

const dir = new URL('../server/drivers/pg/', import.meta.url)
const sql = readdirSync(dir)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(new URL(f, dir), 'utf8'))
  .join('\n')

test('it registers no guard, so no refusal says words of its own', () => {
  assert.doesNotMatch(sql, /INSERT INTO cella\.guard\b/)
  assert.deepEqual(unsaid(sql, [], []), [])
})

// Contact-invoice's fixture log: each of its domain events at every
// version, from 1 to its latest, as the log wrote it.
const log: Written<Event>[] = [
  { v: 1, event: { type: 'billed', n: 1, invoice: 'in-1', contact: 'co-1' } },
  { v: 1, event: { type: 'billed', n: 2, invoice: 'in-1', contact: 'co-2' } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => evolve(m, e), new Map<string, Billing>())
  const billings = replays({ versions, upcasters, fold }, log)
  assert.deepEqual([...billings.values()], [{ invoice: 'in-1', contact: 'co-2' }])
})
