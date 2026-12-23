// expense-project's filing judged by core's guard of the power over every
// circle it changes or binds, on a database holding the app's core, the
// expense and project feats and this graft: filing an expense of Brand's
// under a project of Brand's needs claim-expense over the expense's
// circle and charge-project over the project's. Sofia, a project member
// of the shop by a tenure held for it, files her own expense under it by
// a mandate on the project member role scoped `held`, and under the fair,
// which she is no project member of, is refused, naming Brand. Thomas,
// neither a project member of the shop nor holding charge-project over
// Brand, is refused, naming Brand, and files once he holds it over the
// coop, as finance does. Run by `cella test slice expense-project`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import * as api from '../server/api/index.ts'

// The graft's rebill, called with one item, answering its write's outcome.
const rebill = single(api.rebillExpense)

const db = new pg.Client()
const scope = 'test.example'
const sofia = 'sofia@test.example'
const thomas = 'thomas@test.example'
const as = (who: string): Deps => ({ db, actor: who, sign: signer(scope, who, fixture(who, 'laptop')) })
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)

before(async () => {
  await db.connect()
  // Core's guard of the power alone judges the write: the guard of
  // enabling, and every other, is dropped, so what refuses it is the
  // scope of the actor's mandates.
  await db.query(`DELETE FROM cella.guard WHERE op = 'expense-project:expense:rebill' AND fn <> 'circle_person.empowered(jsonb)'::regprocedure`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('brand', 'Brand')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Sofia'), ($2, 'Thomas')`, [sofia, thomas])
  // Both sit in Brand, claiming its expenses; the project member role is
  // the template membership-project registers, which this database lacks.
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('brand-maker', 'brand', 'Maker'), ('finance', circle.assembly(), 'Finance')`)
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('project-member', '*', 'Project member') ON CONFLICT DO NOTHING`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('brand-maker', circle.assembly(), 'claim-expense', 'm-2026-102/1', '2026-01-01', 'brand'),
       ('project-member', circle.assembly(), 'charge-project', 'm-2026-102/2', '2026-01-01', 'held')`,
  )
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ('brand', $1, 'brand-maker'), ('brand', $2, 'brand-maker')`, [sofia, thomas])
  await db.query(`INSERT INTO project.project (circle, id, title, started) VALUES ('brand', 'shop', 'Online shop', '2026-09-01'), ('brand', 'fair', 'Book fair', '2026-09-01')`)
  await db.query(`INSERT INTO circle.tenure (circle, holder, role, held, since) VALUES ('brand', $1, 'project-member', 'projects/shop', '2026-09-01')`, [sofia])
  await db.query(
    `INSERT INTO expense.expense (circle, id, member, day, label, category, net) VALUES
       ('brand', 'ex-9001', $1, '2026-10-19', 'Print proofs', '606', cella.amount(15000)),
       ('brand', 'ex-9002', $2, '2026-10-20', 'Train', '6251', cella.amount(8000))`,
    [sofia, thomas],
  )
})

after(async () => {
  await db.end()
})

test('a project member files their own expense under the project they hold the role for, and under no other of its circle', async () => {
  const out = await rebill({ expense: 'ex-9001', project: 'shop' }, as(sofia))
  assert.equal(out.state, 'settled', reason(out))
  assert.equal(out.state === 'settled' && out.value.circle, 'brand')
  const why = reason(await rebill({ expense: 'ex-9001', project: 'fair' }, as(sofia)))
  assert.match(why, /^expense-project:expense:rebill binds a record of brand: /, 'it names the op and the fair\'s circle')
  assert.match(why, /charge-project/, 'it names the power the filing asks over the project')
})

test('one who neither is a project member nor holds charge-project over its circle is refused, and files once they hold it over the coop', async () => {
  const why = reason(await rebill({ expense: 'ex-9002', project: 'shop' }, as(thomas)))
  assert.match(why, /^expense-project:expense:rebill binds a record of brand: the actor holds no mandate for charge-project over brand's records/)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES
       ('finance', circle.assembly(), 'charge-project', 'm-2026-102/3', '2026-01-01')`,
  )
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES (circle.assembly(), $1, 'finance')`, [thomas])
  const out = await rebill({ expense: 'ex-9002', project: 'fair' }, as(thomas))
  assert.equal(out.state, 'settled', reason(out))
  const { rows } = await db.query(`SELECT project FROM expense_project.rebill WHERE expense = 'ex-9002'`)
  assert.deepEqual(rows, [{ project: 'fair' }])
})
