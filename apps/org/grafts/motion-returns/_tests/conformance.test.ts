// Motion-returns' conformance: every guard it registers is one its pg
// driver lists, from its rules or SQL's alone; each guard's WHENs are its
// rules, compiled, token for token and in order, and each THEN its
// rule's words; and over generated states, the compiled SQL, run by
// Postgres, refuses and allows as `decide` does in TypeScript, by the
// same rule and in the same words (core db's suite); and a
// fixture log holding each of its domain events at every version replays
// through its upcaster chain into its evolve (core models' `replays`). Run
// by `cella test conformance motion-returns`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { replays, type Written } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { evolve, rules, upcasters, versions, type Adopting, type Approving, type Event, type Moved } from '../shared/models/index.ts'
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

test('every guard motion-returns registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'motion-returns'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

// States near one each command's guard lets stand.
const approving: Parameters<typeof vary<Approving>>[0] = { fitting: { cited: 'mo-1', id: 'mo-1', distribution: '2025' }, others: {}, absent: { id: null } }
const near: Record<string, Parameters<typeof vary<Approving>>[0] | Parameters<typeof vary<Adopting>>[0]> = {
  'returns:distribution:approve': approving,
  'returns:distribution:distribute': approving,
  'returns:part:employ': approving,
  'returns:terms:adopt': {
    fitting: { cited: 'mo-1', id: 'mo-1', policy: 'mo-1/1', motion: 'mo-1', kind: 'rule', action: 'policy' },
    others: { motion: [null, 'mo-2'], kind: [null, 'mandate'], action: [null, 'end'] },
    absent: { id: null },
  },
}

const states = (op: string) => vary(near[op] as Parameters<typeof vary<object>>[0], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// Motion-returns' fixture log: each of its domain events at every
// version, from 1 to its latest, as the log wrote it; a proposal with no
// action to approve a distribution keeps nothing.
const log: Written<Event>[] = [
  { v: 1, event: { type: 'approving', n: 1, motion: 'm-12', approves: [{ n: 1, distribution: '2025' }] } },
  { v: 1, event: { type: 'approving', n: 2, motion: 'm-13', approves: [] } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => evolve(m, e), new Map<string, Moved>())
  const approvals = replays({ versions, upcasters, fold }, log)
  assert.deepEqual([...approvals.values()], [{ motion: 'm-12', n: 1, distribution: '2025' }])
})
