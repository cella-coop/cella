// Motion-proposal's conformance: every guard it registers is one its pg
// driver lists, from its rules or SQL's alone; each guard's WHENs are its
// rules, compiled, token for token and in order, but those SQL alone
// writes; and over generated states, the compiled SQL, run by Postgres,
// refuses and allows as `decide` does in TypeScript, by the same rule
// (core db's suite). Run by `cella test conformance motion-proposal`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, vary } from '@cella/org-db'
import { rules, type Adopting, type Casting, type Considering, type Copying } from '../shared/models/index.ts'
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

test('every guard motion-proposal registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'motion-proposal'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

const [ines, hugo] = ['ines@lanterne.example', 'hugo@lanterne.example']
const today = day('2026-10-24')
const yesterday = day('2026-10-23')

// States near one each command's guard lets stand.
type Near<S extends object> = Record<string, Parameters<typeof vary<S>>[0]>

const considering: Near<Considering> = {
  'motion-proposal:proposal:consider': {
    fitting: {
      motion: 'mo-0001', closed: null, considered: '2026-10-24', consideration: 'mo-0001', weighed: 2, on: today, held: 'co',
      revision: 2, dated: today, named: 'co', circle: 'co', today,
    },
    others: { closed: [yesterday], considered: [null, ''], consideration: [null], weighed: [1], on: [yesterday], dated: [yesterday], held: ['works'], named: [null, 'works'] },
    absent: { motion: null, closed: null, circle: null, consideration: null, weighed: null, on: null, held: null },
  },
}

const adopting: Near<Adopting> = {
  'proposal:proposal:adopt': {
    fitting: { motion: 'mo-0001', choice: null, chosen: null, chosenAt: null, adopted: 'mo-0001', adopts: 2, proposal: 'p-3', revision: 2 },
    others: { choice: ['mo-0001'], chosen: ['p-3', 'p-4'], chosenAt: [2, 1], adopted: [null], adopts: [1, null], revision: [null, 1] },
    absent: { motion: null, choice: null, chosen: null, chosenAt: null, adopted: null, adopts: null },
  },
}

const casting: Near<Casting> = {
  'motion-proposal:ballot:cast': {
    fitting: {
      motion: 'mo-0001', closed: null, circle: 'co', choice: 'mo-0001', member: ines, actor: ines, secret: false, committed: false,
      ballot: 7, cast: 'mo-0001', voter: ines, at: today, held: 'co', today,
    },
    others: {
      closed: [yesterday], choice: [null], member: [hugo, null], actor: [null, hugo], secret: [true], committed: [true],
      ballot: [null], cast: ['mo-0002'], voter: [hugo], at: [yesterday], held: ['works'],
    },
    absent: { motion: null, closed: null, circle: null, choice: null },
  },
}

const copying: Near<Copying> = {
  'motion-proposal:choices:adopt': {
    fitting: {
      policy: 'm-2026-013/1', adopted: today, from: yesterday, circle: 'co', method: 'plurality', credits: null,
      applies: yesterday, owner: 'co', marked: 'plurality', markedCredits: null, today,
    },
    others: { adopted: [yesterday, null], from: [today], owner: ['works', null], marked: [null, 'quadratic'], credits: [100], markedCredits: [100, 50] },
    absent: { policy: null, adopted: null, from: null, circle: null, method: null, credits: null, applies: null, owner: null },
  },
}

const near: Record<string, Parameters<typeof vary<object>>[0]> = { ...considering, ...adopting, ...casting, ...copying }

const states = (op: string) => vary(near[op], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule', async () => {
  for (const g of guards) {
    // The day the payload names is read as written, a string.
    assert.deepEqual(await disagreeing<object>(db, rules, g, states, { considered: 'text' }), [], g.fn)
  }
})
