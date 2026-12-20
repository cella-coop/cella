// Circle-policy's conformance: it writes no rule and registers no guard,
// its guards the motion feat attaches and lists SQL's alone, so its
// guards' words are its rules', over none (core db's `unsaid`); and a
// fixture log holding each of its domain events at every version replays
// through its upcaster chain into its evolve (core models' `replays`).
// Run by `cella test conformance circle-policy`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { unsaid } from '@cella/org-db'
import { replays, type Written } from '@cella/org-models'
import { evolve, none, upcasters, versions, type Event, type Terms } from '../shared/models/index.ts'

const dir = new URL('../server/drivers/pg/', import.meta.url)
const sql = readdirSync(dir)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(new URL(f, dir), 'utf8'))
  .join('\n')

test('it registers no guard, so no THEN says words of its own', () => {
  assert.doesNotMatch(sql, /INSERT INTO cella\.guard\b|\bregister_ask_guard\(/)
  assert.deepEqual(unsaid(sql, [], []), [])
})

const pays: Terms = { circle: 'ag', kind: 'mandate', marks: { role: 'finance', power: 'pay-supplier', limit: '3 000 €' }, until: null, replaces: null }
const publishes: Terms = { circle: 'ag', kind: 'rule', marks: { publish: 'circles, roles' }, until: null, replaces: null }

// Circle-policy's fixture log: each of its domain events at every
// version, from 1 to its latest, as the log wrote it.
const log: Written<Event>[] = [
  { v: 1, event: { type: 'granted', n: 1, policy: 'mo-1/1', terms: pays, applies: '2026-01-01', mandate: 7, revoked: [] } },
  { v: 1, event: { type: 'granted', n: 2, policy: 'mo-1/2', terms: publishes, applies: '2026-01-01', mandate: null, revoked: [] } },
  { v: 1, event: { type: 'revoked', n: 3, policy: 'mo-1/1', ends: '2026-02-01', mandate: 7, revoked: [7] } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce(evolve, none())
  const s = replays({ versions, upcasters, fold }, log)
  assert.deepEqual(s.mandates.get(7), {
    id: 7, policy: 'mo-1/1', issuer: 'ag', grantee: 'finance', power: 'pay-supplier', per: null, procedure: null, scope: null,
    from: '2026-01-01', until: null, revoked: '2026-02-01',
  })
  assert.deepEqual([...s.copies.values()], [{ table: 'publication', policy: 'mo-1/2', from: '2026-01-01', until: null, revoked: null }])
})
