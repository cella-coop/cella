// Employment's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order; and over generated states, the
// compiled SQL, run by Postgres, refuses and allows as `decide` does in
// TypeScript, by the same rule (core db's suite). Run by `cella test
// conformance employment`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, vary } from '@cella/org-db'
import { rules, type Attaching, type Carrying, type Hiring } from '../shared/models/index.ts'
import { guards } from '../server/drivers/pg/rules.ts'

const dir = new URL('../../sql/', import.meta.url)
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

test('every guard employment registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'employment'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})


const [today, first, last] = [day('2026-11-02'), day('2026-11-16'), day('2027-05-15')]

// States near one each command's guard lets stand: a fixed-term worker
// hired today, on the contract the write names.
const fitting: Hiring = {
  address: 'ines@lanterne.example',
  hired: today,
  contract: 'fixed-term',
  start: first,
  until: last,
  minutes: 1800,
  namedContract: 'fixed-term',
  namedStart: first,
  namedUntil: last,
  namedMinutes: 1800,
  today,
}
const near: Record<string, Parameters<typeof vary<Hiring>>[0]> = {
  'employment:worker:hire': {
    fitting,
    others: {
      hired: [day('2026-11-01')],
      namedContract: [null, 'permanent'],
      namedStart: [null, today],
      namedUntil: [null, first],
      until: [null],
      namedMinutes: [null, 2400],
    },
    absent: { address: null, hired: null, contract: null, start: null, until: null, minutes: null },
  },
}

// `carries` judges a hire by the key the payload names alone.
const carrying: Parameters<typeof vary<Carrying>>[0] = {
  fitting: { key: 'a1b2c3' },
  others: { key: [null] },
}

// `attaches` judges an attachment by the worker and the attachment the
// write left.
const attaching: Parameters<typeof vary<Attaching>>[0] = {
  fitting: { worker: 'ines@lanterne.example', attached: 'at-0001' },
  others: { worker: [null], attached: [null] },
}

const states = (fn: string) => (op: string) =>
  (fn === 'employment.carries'
    ? vary(carrying, 400, seedOf(op))
    : fn === 'employment.attaches'
      ? vary(attaching, 400, seedOf(op))
      : vary(near[op], 400, seedOf(op))) as readonly object[]

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing<object>(db, rules, g, states(g.fn)), [], g.fn)
  }
})
