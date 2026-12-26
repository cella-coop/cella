// Policy's conformance: it registers one guard, its founding's,
// `policy.founds`, listed `sqlOnly` in its pg driver, since it reads no
// term, refusing the part settled alone, and declares no rule, since
// its other writes are a passed motion's, so its guards' words are its
// rules', over none (core db's `unsaid`); a fixture log holding each of its domain events at
// every version replays through its upcaster chain into its evolve (core
// models' `replays`). Run by `cella test conformance policy`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { unheld, unlisted, unsaid } from '@cella/org-db'
import { replays, type Written } from '@cella/org-models'
import { evolve, upcasters, versions, type Event, type Evolved, type PolicyRow } from '../shared/models/index.ts'
import { guards } from '../server/drivers/pg/rules.ts'

const dir = new URL('../server/drivers/pg/', import.meta.url)
const sql = readdirSync(dir)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(new URL(f, dir), 'utf8'))
  .join('\n')

const db = new pg.Client()

before(async () => {
  await db.connect()
})

after(async () => {
  await db.end()
})

test('every guard policy registers is listed, sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'policy'`)
  assert.deepEqual(rows, [{ op: 'policy:policy:found', fn: 'policy.founds(jsonb)' }])
  assert.deepEqual(unlisted(rows, guards), [])
})

test('it declares no rule, so no guard\'s WHENs or THENs are a rule\'s', () => {
  assert.deepEqual(unheld(sql, [], guards), [])
  assert.deepEqual(unsaid(sql, [], guards), [])
})

const minimum: PolicyRow = {
  id: 'm-0001/1', circle: 'ag', kind: 'rule', motion: 'm-0001', n: 1, hash: 'ab'.repeat(32), adopted: '2041-02-03',
  applies: '2041-02-03', ends: null, replaces: null, ended_by: null, protected: null, takes: null,
}

// The fixture log: a rule registered, with its one value, and ended.
const log: Written<Event>[] = [
  {
    v: 1,
    event: {
      type: 'registered', n: 1, policy: minimum, wording: { policy: 'm-0001/1', legal: 'At least {minimum: 20 € | more is stricter}', friendly: null },
      values: [{ policy: 'm-0001/1', n: 1, name: 'minimum', type: 'amount', literal: '20 €', value: '2000', currency: 'EUR', stricter: 'more' }],
    },
  },
  { v: 1, event: { type: 'ended', n: 2, policy: 'm-0001/1', ends: '2041-03-01', by: 'm-0002/1' } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce<Evolved>((s, e) => evolve(s, e), { policies: new Map(), wordings: new Map(), values: new Map() })
  const state = replays({ versions, upcasters, fold }, log)
  assert.deepEqual(state.policies.get('m-0001/1'), { ...minimum, ends: '2041-03-01', ended_by: 'm-0002/1' })
  assert.deepEqual([...state.values.values()].map((v) => [v.name, v.value]), [['minimum', '2000']])
})
