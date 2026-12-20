// Expense-file's conformance: every guard it registers is one its
// pg driver lists, from its rules or SQL's alone; each guard's WHENs are
// its rules, compiled, token for token and in order, and each THEN its
// rule's words; and over generated states, the compiled SQL, run by
// Postgres, refuses and allows as `decide` does in TypeScript, by the
// same rule and in the same words (core db's suite); and a
// fixture log holding each of its domain events at every version replays
// through its upcaster chain into its evolve (core models' `replays`). Run
// by `cella test conformance expense-file`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { replays, type Written } from '@cella/org-models'
import { evolve, rules, upcasters, versions, type Attaching, type Event, type Linked } from '../shared/models/index.ts'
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

test('every guard expense-file registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'expense-file'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

const [sofia, hugo] = ['sofia@lanterne.example', 'hugo@lanterne.example']

// States near one each command's guard lets stand.
const fitting: Attaching = { action: null, file: 'fi-0001', named: 'ex-0001', id: 'ex-0001', member: sofia, status: 'draft', attached: 'fi-0001', stored: null, actor: sofia }
const others = { file: [null], member: [hugo], status: ['submitted', 'refused', 'reimbursed'], attached: [null], actor: [null, hugo] } as const
const absent = { id: null, member: null, status: null, attached: null }
const near: Record<string, Parameters<typeof vary<Attaching>>[0]> = {
  'expense-file:expense:attach': { fitting: { ...fitting, action: 'expense-file:expense:attach' }, others, absent },
  'expense:expense:capture': { fitting: { ...fitting, action: 'expense:expense:capture' }, others, absent },
}

const states = (op: string) => vary(near[op], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// Expense-file's fixture log: each of its domain events at every version,
// from 1 to its latest, as the log wrote it.
const log: Written<Event>[] = [
  { v: 1, event: { type: 'receipted', n: 1, expense: 'ex-1', file: 'fi-1' } },
  { v: 1, event: { type: 'receipted', n: 2, expense: 'ex-1', file: 'fi-2' } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => evolve(m, e), new Map<string, Linked>())
  const receipts = replays({ versions, upcasters, fold }, log)
  assert.deepEqual([...receipts.values()], [{ expense: 'ex-1', file: 'fi-1' }, { expense: 'ex-1', file: 'fi-2' }])
})
