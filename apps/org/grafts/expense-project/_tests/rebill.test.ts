// Filing an expense under a project, on a database holding the app's
// core, the expense and project feats and this graft: the handler loads
// the expense, its filing and the project, evolves the filing by its
// domain event and judges it by expense-project's rules before anything
// is written, in the rule's words; a second filing replaces the first.
// Run by `cella test slice expense-project`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import * as api from '../server/api/index.ts'
import { filed as placesOf } from '../server/drivers/pg/rebill.ts'

// The graft's rebill, called with one item, answering its write's outcome.
const rebill = single(api.rebillExpense)

const db = new pg.Client()
const scope = 'test.example'
const sofia = 'sofia@test.example'
const thomas = 'thomas@test.example'
const as = (who: string): Deps => ({ db, actor: who, sign: signer(scope, who, fixture(who, 'laptop')) })
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)
const filed = async () => (await db.query<{ expense: string; project: string }>('SELECT expense, project FROM expense_project.rebill ORDER BY expense')).rows

before(async () => {
  await db.connect()
  // Every actor holds every power, in place of core's guard on every power,
  // which reads seats and mandates this test does not make.
  // Every feature is enabled everywhere too, in place of core's guard on
  // enabling, which reads a layout this test does not make.
  await db.query(`DELETE FROM cella.guard WHERE fn IN ('circle_person.empowered(jsonb)'::regprocedure, 'circle.enabling(jsonb)'::regprocedure)`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  await db.query(
    `INSERT INTO project.project (id, title, started, archived) VALUES
       ('shop', 'Online shop', '2026-09-01', NULL), ('fair', 'Book fair', '2026-09-01', NULL), ('catalogue', 'Catalogue', '2026-06-01', '2026-09-30')`,
  )
  await db.query(
    `INSERT INTO expense.expense (id, member, day, label, category, net) VALUES
       ('ex-9001', $1, '2026-10-19', 'Print proofs', '606', cella.amount(15000)),
       ('ex-9002', $2, '2026-10-20', 'Train', '6251', cella.amount(8000))`,
    [sofia, thomas],
  )
})

after(async () => {
  await db.end()
})

test('a member files their own expense under a live project, and a second filing replaces the first', async () => {
  const out = await rebill({ expense: 'ex-9001', project: 'shop' }, as(sofia))
  assert.equal(out.state, 'settled', reason(out))
  const { rows: [{ circle }] } = await db.query<{ circle: string }>(`SELECT circle FROM expense.expense WHERE id = 'ex-9001'`)
  assert.deepEqual(out.state === 'settled' && out.value, { expense: 'ex-9001', project: 'shop', circle })
  const again = await rebill({ expense: 'ex-9001', project: 'fair' }, as(sofia))
  assert.equal(again.state, 'settled', reason(again))
  assert.deepEqual(await filed(), [{ expense: 'ex-9001', project: 'fair' }])
  const { rows } = await db.query<{ form: Record<string, unknown> }>(`SELECT form FROM cella.log WHERE op = 'expense-project:expense:rebill' ORDER BY n`)
  assert.deepEqual(rows.map((r) => r.form.project), ['shop', 'fair'])
})

test('a filing is refused in its rule\'s words: another member\'s expense, no project, an archived one, and no expense', async () => {
  assert.equal(reason(await rebill({ expense: 'ex-9002', project: 'shop' }, as(sofia))), 'ex-9002 is another member\'s expense, and a member files only their own. File an expense of your own.')
  assert.equal(reason(await rebill({ expense: 'ex-9001', project: 'nowhere' }, as(sofia))), 'no project nowhere. Name a project the coop holds.')
  assert.match(reason(await rebill({ expense: 'ex-9001', project: 'catalogue' }, as(sofia))), /^catalogue was archived on \d{4}-\d{2}-\d{2}\. File it under a live project\.$/)
  assert.equal(reason(await rebill({ expense: 'ex-9999', project: 'shop' }, as(sofia))), 'no expense ex-9999. Name an expense the coop holds.')
  await db.query(`UPDATE expense.expense SET status = 'submitted', submitted = '2026-10-21' WHERE id = 'ex-9002'`)
  await db.query(`UPDATE expense.expense SET status = 'refused', decided = '2026-10-22', decider = $1 WHERE id = 'ex-9002'`, [sofia])
  assert.equal(reason(await rebill({ expense: 'ex-9002', project: 'shop' }, as(thomas))), 'ex-9002 is refused. File an expense still open.')
  // Nothing of a refused filing stays.
  assert.deepEqual(await filed(), [{ expense: 'ex-9001', project: 'fair' }])
})

// What `run` reads as the app for one who holds no mandate here, through
// the row-level policies the feats' published queries read under.
const asNobody = async <T>(run: () => Promise<T>): Promise<T> => {
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', 'nobody@test.example', true)`)
    return await run()
  } finally {
    await db.query('ROLLBACK')
  }
}

test('the projects an expense may be filed under read as their reader: one who reads no project reads none', async () => {
  assert.deepEqual((await placesOf(db, ['ex-9002']))[0].projects.map((p) => p.id), ['fair', 'shop'])
  assert.deepEqual(await asNobody(() => placesOf(db, ['ex-9002'])), [{ project: null, title: null, restricted: false, projects: [] }])
})
