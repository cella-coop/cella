// invoice-project's link judged by core's guard of the power over every
// circle it changes or binds, on a database holding the app's core, the
// invoice and project feats and this graft: charging an invoice of
// Brand's to a project of Brand's needs issue-invoice over the invoice's
// circle and charge-project over the project's. Sofia, a project member
// of the shop by a tenure held for it, charges an invoice to it by a
// mandate on the project member role scoped `held`, and to the fair,
// which she is no project member of, is refused, naming Brand. Julien,
// neither a project member of the shop nor holding charge-project over
// Brand, is refused, naming Brand, and charges once he holds it over the
// coop, as finance does. Run by `cella test slice invoice-project`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import * as api from '../server/api/index.ts'

// The graft's link, called with one item, answering its write's outcome.
const link = single(api.linkInvoice)

const db = new pg.Client()
const scope = 'test.example'
const sofia = 'sofia@test.example'
const julien = 'julien@test.example'
const as = (who: string): Deps => ({ db, actor: who, sign: signer(scope, who, fixture(who, 'laptop')) })
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)

before(async () => {
  await db.connect()
  // Core's guard of the power alone judges the write: the guard of
  // enabling, and every other, is dropped, so what refuses it is the
  // scope of the actor's mandates.
  await db.query(`DELETE FROM cella.guard WHERE op = 'invoice-project:invoice:link' AND fn <> 'circle_person.empowered(jsonb)'::regprocedure`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('brand', 'Brand')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Sofia'), ($2, 'Julien')`, [sofia, julien])
  // Both sit in Brand, invoicing its work; the project member role is the
  // template membership-project registers, which this database lacks.
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('brand-biller', 'brand', 'Biller'), ('finance', circle.assembly(), 'Finance')`)
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('project-member', '*', 'Project member') ON CONFLICT DO NOTHING`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('brand-biller', circle.assembly(), 'issue-invoice', 'm-2026-102/1', '2026-01-01', 'brand'),
       ('project-member', circle.assembly(), 'charge-project', 'm-2026-102/2', '2026-01-01', 'held')`,
  )
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ('brand', $1, 'brand-biller'), ('brand', $2, 'brand-biller')`, [sofia, julien])
  await db.query(`INSERT INTO project.project (circle, id, title, started) VALUES ('brand', 'shop', 'Online shop', '2026-09-01'), ('brand', 'fair', 'Book fair', '2026-09-01')`)
  await db.query(`INSERT INTO circle.tenure (circle, holder, role, held, since) VALUES ('brand', $1, 'project-member', 'projects/shop', '2026-09-01')`, [sofia])
  await db.query(`INSERT INTO invoice.series (name, next) VALUES ('F-2026', 3)`)
  // Two invoices of one line each, their nets their lines', made in one
  // transaction since lines balancing an invoice is checked at commit.
  await db.query('BEGIN')
  for (const n of [1, 2]) {
    await db.query(
      `INSERT INTO invoice.invoice (circle, id, series, number, issued, due, bill_to, label, net, total)
       VALUES ('brand', $1, 'F-2026', $2, '2026-10-01', '2026-10-31', 'Maison Ferrand', 'Design', cella.amount(60000), cella.amount(60000))`,
      [`F-2026-000${n}`, n],
    )
    await db.query(
      `INSERT INTO invoice.line (circle, invoice, n, description, quantity, unit_price, amount, vat_rate)
       VALUES ('brand', $1, 1, 'Design, 1 day', 1, cella.amount(60000), cella.amount(60000), 0)`,
      [`F-2026-000${n}`],
    )
  }
  await db.query('COMMIT')
})

after(async () => {
  await db.end()
})

test('a project member charges an invoice to the project they hold the role for, and to no other of its circle', async () => {
  const out = await link({ invoice: 'F-2026-0001', project: 'shop' }, as(sofia))
  assert.equal(out.state, 'settled', reason(out))
  assert.equal(out.state === 'settled' && out.value.circle, 'brand')
  const why = reason(await link({ invoice: 'F-2026-0001', project: 'fair' }, as(sofia)))
  assert.match(why, /^invoice-project:invoice:link binds a record of brand: /, 'it names the op and the fair\'s circle')
  assert.match(why, /charge-project/, 'it names the power the charge asks over the project')
})

test('one who neither is a project member nor holds charge-project over its circle is refused, and charges once they hold it over the coop', async () => {
  const why = reason(await link({ invoice: 'F-2026-0002', project: 'shop' }, as(julien)))
  assert.match(why, /^invoice-project:invoice:link binds a record of brand: the actor holds no mandate for charge-project over brand's records/)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES
       ('finance', circle.assembly(), 'charge-project', 'm-2026-102/3', '2026-01-01')`,
  )
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES (circle.assembly(), $1, 'finance')`, [julien])
  const out = await link({ invoice: 'F-2026-0002', project: 'fair' }, as(julien))
  assert.equal(out.state, 'settled', reason(out))
  const { rows } = await db.query(`SELECT project FROM invoice_project.charge WHERE invoice = 'F-2026-0002'`)
  assert.deepEqual(rows, [{ project: 'fair' }])
})
