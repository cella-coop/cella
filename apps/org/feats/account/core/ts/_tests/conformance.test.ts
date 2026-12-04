// Account's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order, `account.owns`' from `owning`,
// a second guard on the member's own freeze; and over generated states,
// the compiled SQL, run by Postgres, refuses and allows as `decide` does
// in TypeScript, by the same rule (core db's suite). Run by `cella test
// conformance account`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, vary } from '@cella/org-db'
import { owning, rules, type Adopting, type Freezing, type Owning, type Perioded } from '../src/models/index.ts'
import { guards, owns } from '../src/drivers/rules.ts'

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

const others = guards.filter((g) => g !== owns)

test('every guard account registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'account'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, others), [])
  assert.deepEqual(unheld(sql, owning, [owns]), [])
})

const [sofia, hugo] = ['sofia@lanterne.example', 'hugo@lanterne.example']
const today = day('2026-10-24')
const yesterday = day('2026-10-23')

type Near<S extends object> = Parameters<typeof vary<S>>[0]

// States near one each command's guard lets stand.
const period: Perioded = { month: '2026-09', closed: today, end: day('2026-10-01'), earlier: 0, held: 3, spanned: 3, today }
const gone = { month: null, closed: null, end: null }
const near: Record<string, Near<Perioded> | Near<Freezing> | Near<Owning> | Near<Adopting>> = {
  'account:period:close': {
    fitting: period,
    others: { closed: [null, yesterday, day('2026-09-30')], end: [day('2026-10-25'), today], earlier: [1, 2] },
    absent: gone,
  },
  'account:period:open': {
    fitting: { ...period, month: '2026-11', closed: null, end: day('2026-12-01'), held: 4, spanned: 4 },
    others: { held: [3, 5], spanned: [5] },
    absent: gone,
  },
  freeze: { fitting: { holder: sofia, unfrozen: 0 }, others: { holder: [null], unfrozen: [1, 2] } },
  own: { fitting: { whose: sofia, actor: sofia }, others: { whose: [null, hugo], actor: [null, hugo] } },
  'account:terms:adopt': {
    fitting: { id: 't-2026-1', terms: 't-2026-1', adopted: today, span: 48, today },
    others: { terms: [null, 't-2026-2'], adopted: [yesterday], span: [60, 61, null] },
    absent: { id: null, adopted: null, span: null },
  },
}

const states = (fn: string) => (op: string) =>
  vary((near[fn === 'account.freezes' ? 'freeze' : fn === 'account.owns' ? 'own' : op]) as Near<object>, 600, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule', async () => {
  for (const g of others) {
    assert.deepEqual(await disagreeing(db, rules, g, states(g.fn)), [], g.fn)
  }
  assert.deepEqual(await disagreeing(db, owning, owns, states(owns.fn)), [], owns.fn)
})
