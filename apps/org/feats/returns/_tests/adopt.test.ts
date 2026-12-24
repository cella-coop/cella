// The adoption's handler, on a database holding only the app's core and
// this feat: it loads, decides, evolves and appends, copying a work share
// rule into the terms evolve makes of it; a rule copied already is
// refused at the load, and one of no value of this feat's by returns'
// rules, before anything is written; an append over a rule another write
// copied since the load is refused, and nothing is copied. Run by `cella
// test slice returns`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import * as api from '../server/api/index.ts'
import * as handlers from '../server/handlers/adopt.ts'
import { postgres } from '../server/drivers/pg/returns.ts'
import type { Open } from '../server/ports/index.ts'
import type { Adopt } from '../shared/models/terms.ts'

const db = new pg.Client()
const scope = 'test.example'
const actor = 'yusuf@test.example'
const as: Deps = { db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) }
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)

// The adoption called with one item, through the api and on a port of the
// test's own.
const adopt = single(api.adoptTerms)
const adopting = (input: Adopt, deps: Deps, open: Open) => single(handlers.adopt, open)(input, deps)

const rule =
  'The work share is divided {returns_salary: 60 % | more is stricter} by pay, {returns_hours: 40 % | more is stricter} by time worked ' +
  'and {returns_equal: 0 % | more is stricter} in equal parts; {returns_capital: 50 % | more is stricter} of an associate\'s part buys shares'

// A rule the assembly adopted on the verdict date, applying from 2027.
const adopted = async (legal: string, n: number) =>
  (await db.query<{ id: string }>(`SELECT policy.adopt('ag', 'rule', $1, NULL, 'm-2026-030', $2, '2027-01-01'::date, NULL, NULL) AS id`, [legal, n])).rows[0].id

const copied = async (policy: string) => (await db.query<{ id: string }>('SELECT id FROM returns.terms WHERE policy = $1', [policy])).rows.map((r) => r.id)

// A port whose append runs another write first, on the same transaction,
// between the load and the append.
const racing = (sql: string): Open => (tx) => {
  const port = postgres(tx)
  return {
    ...port,
    async appendTerms(policy) {
      await tx.query(sql, [policy])
      return port.appendTerms(policy)
    },
  }
}

before(async () => {
  await db.connect()
  // Returns' own guards of the adoption alone judge it: every other guard
  // on it, the power's and enabling's among them, is dropped.
  await db.query(
    `DELETE FROM cella.guard WHERE op = 'returns:terms:adopt' AND fn NOT IN ('returns.copies(jsonb)'::regprocedure, 'returns.adopts(jsonb)'::regprocedure)`,
  )
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
})

after(async () => {
  await db.end()
})

test('a work share rule is copied into the terms evolve makes of it, adopted on its day, and refused at the load once copied', async () => {
  const policy = await adopted(rule, 1)
  const out = await adopt({ policy, motion: 'm-2026-030' }, as)
  assert.equal(out.state, 'settled', reason(out))
  assert.deepEqual(out.state === 'settled' && out.value, { policy, motion: 'm-2026-030', terms: policy.replaceAll('/', '-'), adopted: '2026-10-24' })
  assert.deepEqual(await copied(policy), [policy.replaceAll('/', '-')])
  assert.equal(reason(await adopt({ policy, motion: 'm-2026-030' }, as)), `${policy} are copied into terms already`)
})

test('a rule of no value of this feat\'s is refused by returns\' rules, before anything is written', async () => {
  const policy = await adopted('Remote work is at most {remote_days: 3 | less is stricter} days a week', 2)
  assert.equal(reason(await adopt({ policy, motion: 'm-2026-030' }, as)), `no terms copy ${policy}. Name a rule the coop adopted.`)
  assert.deepEqual(await copied(policy), [])
})

test('an append over a rule another write copied since the load is refused, and nothing is copied', async () => {
  const policy = await adopted(rule.replace('60 %', '70 %').replace('40 %', '30 %'), 3)
  const out = await adopting({ policy, motion: 'm-2026-030' }, as, racing('SELECT returns.terms_from($1)'))
  assert.equal(reason(out), `${policy} are copied into terms already`)
  assert.deepEqual(await copied(policy), [], 'the refusal rolled the other write back with it')
})
