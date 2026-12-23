// The distributions' handlers, on a database holding only the app's core
// and this feat: each loads, decides, evolves and appends. A year is
// drafted with the shares evolve splits, drafted again while it is not
// approved, approved with the parts its division makes and distributed;
// one approved or distributed is refused at the load in its trigger's
// words, and one not approved in its guard's; an append over a
// distribution another write moved since the load, a redraft of its
// surplus or its percents among them, is refused, and nothing is
// written. A redraft of the same surplus takes the basis of the terms
// governing its year now. A call of several drafts is signed once, each
// year standing alone. Run by `cella test slice returns`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, write, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import * as api from '../server/api/index.ts'
import * as approves from '../server/handlers/approve.ts'
import * as drafts from '../server/handlers/draft.ts'
import { postgres } from '../server/drivers/pg/returns.ts'
import type { Open } from '../server/ports/index.ts'
import type { Approve, Draft } from '../shared/models/distribution.ts'

const db = new pg.Client()
const scope = 'test.example'
const actor = 'yusuf@test.example'
const as: Deps = { db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) }
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)

// Each command called with one item, through the api and on a port of the
// test's own.
const { distributing } = api
const draft = single(api.draftDistribution)
const approve = single(api.approveDistribution)
const drafting = (input: Draft, deps: Deps, open: Open) => single(drafts.draft, open)(input, deps)
const approving = (input: Approve, deps: Deps, open: Open) => single(approves.approve, open)(input, deps)

const all = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows

// A split of `surplus` cents, 45 % to work, 15 % to the legal reserve,
// 39.5 % to development and 0.5 % as interest.
const split = (year: number, surplus: number) => ({ year, surplus, work: 45_00, legal: 15_00, development: 39_50, interest: 50 })

// A port whose append runs another write first, on the same transaction,
// between the load and the append.
const racing = (sql: string): Open => (tx) => {
  const port = postgres(tx)
  return {
    ...port,
    async append(next, from, shares) {
      await tx.query(sql)
      return port.append(next, from, shares)
    },
  }
}

before(async () => {
  await db.connect()
  // Returns' own guards of the distributions alone judge them: every
  // other guard on them, the power's and enabling's among them, is
  // dropped.
  await db.query(
    `DELETE FROM cella.guard WHERE op LIKE 'returns:distribution:%'
       AND fn NOT IN ('returns.drafts(jsonb)'::regprocedure, 'returns.splits(jsonb)'::regprocedure,
                      'returns.divides(jsonb)'::regprocedure, 'returns.distributes(jsonb)'::regprocedure)`,
  )
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  // Terms dividing the work share in equal parts from 2020, and an
  // extender's division giving it all to one worker.
  await db.query(`INSERT INTO returns.terms (id, policy, "from", salary, hours, equal, capital, adopted) VALUES ('t-2020', 't-2020', 2020, 0, 0, 100, 0, '2020-01-15')`)
  await db.query(`CREATE SCHEMA extender`)
  await db.query(
    `CREATE FUNCTION extender.equally(ref text) RETURNS TABLE (worker text, basis text, quantity bigint, paid_in text, cents bigint) LANGUAGE sql AS $$
       VALUES ('ana@test.example', 'equal', 1::bigint, NULL, returns.portion(ref, 'equal'))
     $$`,
  )
  await db.query(`SELECT returns.register_division('equal', 'extender.equally(text)')`)
})

after(async () => {
  await db.end()
})

test('a year is drafted with the shares evolve splits, drafted again, approved with its parts and distributed', async () => {
  const first = await draft(split(2024, 40_000_00), as)
  assert.equal(first.state, 'settled', reason(first))
  assert.equal(first.state === 'settled' && first.value.distribution, '2024')
  const again = await draft(split(2024, 50_000_01), as)
  assert.equal(again.state, 'settled', reason(again))
  assert.deepEqual(await all(`SELECT basis, cella.minor(surplus)::int AS surplus, approved FROM returns.distribution WHERE id = '2024'`), [
    { basis: 'equal', surplus: 50_000_01, approved: null },
  ])
  assert.deepEqual(await all(`SELECT kind, percent::float8 AS percent, cella.minor(amount)::int AS cents FROM returns.share WHERE distribution = '2024' ORDER BY kind`), [
    { kind: 'development', percent: 39.5, cents: 19_750_00 },
    { kind: 'interest', percent: 0.5, cents: 250_00 },
    { kind: 'legal', percent: 15, cents: 7_500_00 },
    { kind: 'work', percent: 45, cents: 22_500_01 },
  ])

  const early = await write(as, distributing({ distribution: '2024', motion: 'm-1' }))
  assert.equal(reason(early), '2024 is not approved by the assembly. Approve it by motion first.')
  const approved = await approve({ distribution: '2024', motion: 'm-1' }, as)
  assert.equal(approved.state, 'settled', reason(approved))
  assert.deepEqual(approved.state === 'settled' && approved.value, { distribution: '2024', motion: 'm-1', approved: '2026-10-24', currency: 'EUR' })
  assert.deepEqual(await all(`SELECT worker, basis, cella.minor(amount)::int AS cents FROM returns.part WHERE distribution = '2024'`), [
    { worker: 'ana@test.example', basis: 'equal', cents: 22_500_01 },
  ])
  assert.equal(reason(await draft(split(2024, 1), as)), 'the 2024 surplus was approved on 2026-10-24')
  assert.equal(reason(await approve({ distribution: '2024', motion: 'm-1' }, as)), 'the 2024 surplus was approved on 2026-10-24')

  const distributed = await write(as, distributing({ distribution: '2024', motion: 'm-1' }))
  assert.equal(distributed.state, 'settled', reason(distributed))
  assert.deepEqual(distributed.state === 'settled' && distributed.value, {
    distribution: '2024', motion: 'm-1', distributed: '2026-10-24', year: 2024, surplus: 50_000_01, currency: 'EUR',
  })
  assert.equal(reason(await write(as, distributing({ distribution: '2024', motion: 'm-1' }))), 'the 2024 surplus was distributed on 2026-10-24')
  assert.equal(reason(await approve({ distribution: '1999', motion: 'm-1' }, as)), 'no distribution 1999. Name a year the coop drafted a distribution for.')
})

test('a year not over is refused by returns\' rules, before anything is written', async () => {
  const drafted = await draft(split(2026, 10_000_00), as)
  assert.equal(drafted.state, 'settled', reason(drafted))
  assert.equal(reason(await approve({ distribution: '2026', motion: 'm-1' }, as)), '2026 is not over. Approve it once its year is over.')
  assert.deepEqual(await all(`SELECT approved FROM returns.distribution WHERE id = '2026'`), [{ approved: null }])
})

test('an append over a distribution another write moved since the load is refused, and nothing is written', async () => {
  const raced = await drafting(split(2023, 10_000_00), as, racing(`INSERT INTO returns.distribution (id, year, surplus, basis) VALUES ('2023', 2023, cella.amount(1), 'equal')`))
  assert.equal(reason(raced), '2023 moved on since it was read')
  assert.deepEqual(await all(`SELECT id FROM returns.distribution WHERE year = 2023`), [], 'the refusal rolled the other write back with it')

  assert.equal((await draft(split(2023, 10_000_00), as)).state, 'settled')
  const moved = await approving({ distribution: '2023', motion: 'm-1' }, as, racing(`UPDATE returns.distribution SET approved = cella.verdict_date() WHERE id = '2023'`))
  assert.equal(reason(moved), '2023 moved on since it was read')
  assert.deepEqual(await all(`SELECT approved FROM returns.distribution WHERE id = '2023'`), [{ approved: null }])
})

test('a redraft between the load and the append refuses the draft or approval it raced, and nothing is written', async () => {
  const shares = `SELECT kind, percent::float8 AS percent, cella.minor(amount)::int AS cents FROM returns.share WHERE distribution = '2022' ORDER BY kind`
  assert.equal((await draft(split(2022, 10_000_00), as)).state, 'settled')
  const before = await all(shares)

  // A redraft of another surplus, its dates as they were.
  const surplus = racing(`UPDATE returns.distribution SET surplus = cella.amount(20_000_00) WHERE id = '2022'`)
  assert.equal(reason(await approving({ distribution: '2022', motion: 'm-1' }, as, surplus)), '2022 moved on since it was read')
  assert.equal(reason(await drafting(split(2022, 30_000_00), as, surplus)), '2022 moved on since it was read')

  // A redraft of the same surplus at other percents: the legal reserve's
  // and development's shares swapped, its surplus and dates as they were.
  const swapped = racing(
    `UPDATE returns.share s SET percent = o.percent, amount = o.amount FROM returns.share o
     WHERE s.distribution = '2022' AND o.distribution = '2022' AND s.kind <> o.kind
       AND s.kind IN ('legal', 'development') AND o.kind IN ('legal', 'development')`,
  )
  assert.equal(reason(await approving({ distribution: '2022', motion: 'm-1' }, as, swapped)), '2022 moved on since it was read')
  assert.equal(reason(await drafting(split(2022, 10_000_00), as, swapped)), '2022 moved on since it was read')

  assert.deepEqual(await all(`SELECT cella.minor(surplus)::int AS surplus, approved FROM returns.distribution WHERE id = '2022'`), [{ surplus: 10_000_00, approved: null }])
  assert.deepEqual(await all(shares), before, 'the refusal rolled the redraft back with it')
  assert.deepEqual(await all(`SELECT worker FROM returns.part WHERE distribution = '2022'`), [])
})

test('a redraft of the same surplus takes the basis of terms adopted since its year was drafted', async () => {
  const basis = `SELECT basis, basis = returns.basis_of(returns.terms_for(year)) AS governed FROM returns.distribution WHERE id = '2030'`
  assert.equal((await draft(split(2030, 10_000_00), as)).state, 'settled')
  assert.deepEqual(await all(basis), [{ basis: 'equal', governed: true }])
  // Terms dividing the work share by hours from 2030, adopted after the draft.
  await db.query(`INSERT INTO returns.terms (id, policy, "from", salary, hours, equal, capital, adopted) VALUES ('t-2030', 't-2030', 2030, 0, 100, 0, 0, '2026-10-24')`)
  assert.deepEqual(await all(basis), [{ basis: 'equal', governed: false }])
  const again = await draft(split(2030, 10_000_00), as)
  assert.equal(again.state, 'settled', reason(again))
  assert.deepEqual(await all(basis), [{ basis: 'hours', governed: true }])
})

test('a call of drafts is signed once and each year stands alone: one distributed is refused by its place, and the other is drafted', async () => {
  const called = await api.draftDistribution([split(2024, 1), split(2031, 10_000_00)], as)
  assert.deepEqual(called.refused, [{ item: 0, reason: 'the 2024 surplus was distributed on 2026-10-24', fix: null }])
  assert.deepEqual(called.applied.map((d) => d.distribution), ['2031'])
  assert.notEqual(called.entry, null, 'the call is one entry')
  assert.deepEqual(await all(`SELECT id FROM returns.distribution WHERE id = '2031'`), [{ id: '2031' }])
  await assert.rejects(api.approveDistribution([{ distribution: '2031', motion: 'm-1' }], as, { atomic: false }), /declares atomic true, not its caller's choice/)
})
