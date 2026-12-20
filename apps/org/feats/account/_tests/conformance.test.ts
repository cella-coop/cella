// Account's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order, the two on the member's own
// freeze each by the rules it names; and over generated states, the
// compiled SQL, run by Postgres, refuses and allows as `decide` does in
// TypeScript, by the same rule and in the same words, each guard's
// THENs its rules' words (core db's suite); and a fixture log
// holding each of its domain events at every version replays through its
// upcaster chain into its evolve (core models' `replays`). Run by `cella
// test conformance account`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { empty, evolve, rules, upcasters, versions, type Adopting, type Event, type Evolved, type Freezing, type Owning, type Perioded } from '../shared/models/index.ts'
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

test('every guard account registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'account'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

const [sofia, hugo] = ['sofia@lanterne.example', 'hugo@lanterne.example']
const today = day('2026-10-24')
const yesterday = day('2026-10-23')

type Near<S extends object> = Parameters<typeof vary<S>>[0]

// States near one each command's guard lets stand.
const period: Perioded = { named: '2026-09', month: '2026-09', closed: today, end: day('2026-10-01'), earlier: 0, held: 3, spanned: 3, today }
const gone = { month: null, closed: null, end: null }
const near: Record<string, Near<Perioded> | Near<Freezing> | Near<Owning> | Near<Adopting>> = {
  'account:period:close': {
    fitting: period,
    others: { closed: [null, yesterday, day('2026-09-30')], end: [day('2026-10-25'), today], earlier: [1, 2] },
    absent: gone,
  },
  'account:period:open': {
    fitting: { ...period, named: '2026-11', month: '2026-11', closed: null, end: day('2026-12-01'), held: 4, spanned: 4 },
    others: { held: [3, 5], spanned: [5] },
    absent: gone,
  },
  freeze: { fitting: { holder: sofia, unfrozen: 0, circles: 'root', circle: 'root' }, others: { holder: [null], unfrozen: [1, 2] } },
  own: { fitting: { whose: sofia, actor: sofia }, others: { whose: [null, hugo], actor: [null, hugo] } },
  'account:terms:adopt': {
    fitting: { policy: 'account/2026-1', id: 't-2026-1', terms: 't-2026-1', adopted: today, span: 48, today },
    others: { terms: [null, 't-2026-2'], adopted: [yesterday], span: [60, 61, null] },
    absent: { id: null, adopted: null, span: null },
  },
}

const states = (fn: string) => (op: string) =>
  vary((near[fn === 'account.freezes' ? 'freeze' : fn === 'account.owns' ? 'own' : op]) as Near<object>, 600, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states(g.fn)), [], g.fn)
  }
})

// Each domain event at every version, v1 for each today, on the chart:
// an account opened, a holder's capital account opened under it, a
// period opened and closed, terms adopted, the capital account frozen
// then erased.
const capitalLabel = { $commit: 'a1'.repeat(32) }
const log: Written<Event>[] = [
  { v: 1, event: { type: 'opened', n: 1, code: '101', label: 'Capital' } },
  { v: 1, event: { type: 'held', n: 2, code: '1011', parent: '101', holder: sofia, label: capitalLabel } },
  { v: 1, event: { type: 'begun', n: 3, month: '2026-10' } },
  { v: 1, event: { type: 'closed', n: 4, month: '2026-10', date: '2026-11-01' } },
  { v: 1, event: { type: 'adopted', n: 5, policy: 'account/2026-1', terms: 'account-2026-1', adopted: '2026-10-24' } },
  { v: 1, event: { type: 'frozen', n: 6, accounts: ['1011'] } },
  { v: 1, event: { type: 'erased', n: 7, holder: sofia } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]): Evolved => events.reduce((s, e) => evolve(s, e), empty())
  const chart = replays({ versions, upcasters, fold }, log)
  assert.equal(chart.accounts.get('1011')?.frozen, true)
  assert.equal(chart.accounts.get('1011')?.committed?.commitment, null)
  assert.equal(chart.periods.get('2026-10')?.closed, '2026-11-01')
})
