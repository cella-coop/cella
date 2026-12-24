// contact-invoice's link judged by core's guard of the power over every
// circle it changes or binds, on a database holding the app's core, the
// contact and invoice feats and this graft: an invoice of Web's linked
// to a client of Ops's needs issue-invoice over Web's invoices and
// edit-contact over Ops's contacts, so it is refused, naming Ops, while
// the actor holds the first alone, and settles once they hold both, its
// entry naming the invoice's circle. Run by `cella test slice
// contact-invoice`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import * as api from '../server/api/index.ts'

// The graft's link, called with one item, answering its write's outcome.
const link = single(api.linkBilling)

const db = new pg.Client()
const scope = 'test.example'
const actor = 'julien@test.example'
const as: Deps = { db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) }
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)

before(async () => {
  await db.connect()
  // Core's guard of the power alone judges the write: the guard of
  // enabling, and every other, is dropped, so what refuses it is the
  // scope of the actor's mandates.
  await db.query(`DELETE FROM cella.guard WHERE op = 'contact-invoice:billing:link' AND fn <> 'circle_person.empowered(jsonb)'::regprocedure`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web'), ('ops', 'Ops')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Julien')`, [actor])
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('web-finance', 'web', 'Web finance'), ('ops-lead', 'ops', 'Ops lead')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('web-finance', circle.assembly(), 'issue-invoice', 'm-2026-102/1', '2026-01-01', 'web')`,
  )
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ('web', $1, 'web-finance')`, [actor])
  await db.query(`INSERT INTO contact.contact (circle, id, name, client) VALUES ('ops', 'halles', 'Les Halles Paysannes', 'active')`)
  await db.query(`INSERT INTO invoice.series (name, next) VALUES ('F-2026', 2)`)
  // An invoice of one line, its net its line's, made in one transaction
  // since its lines balancing it is checked at commit.
  await db.query('BEGIN')
  await db.query(
    `INSERT INTO invoice.invoice (circle, id, series, number, issued, due, bill_to, label, net, total)
     VALUES ('web', 'F-2026-0001', 'F-2026', 1, '2026-10-01', '2026-10-31', 'Les Halles Paysannes', 'Design', cella.amount(60000), cella.amount(60000))`,
  )
  await db.query(
    `INSERT INTO invoice.line (circle, invoice, n, description, quantity, unit_price, amount, vat_rate)
     VALUES ('web', 'F-2026-0001', 1, 'Design, 1 day', 1, cella.amount(60000), cella.amount(60000), 0)`,
  )
  await db.query('COMMIT')
})

after(async () => {
  await db.end()
})

test("an invoice of Web's is linked to a client of Ops's only by one holding power over both circles", async () => {
  const billing = { invoice: 'F-2026-0001', contact: 'halles' }
  assert.match(reason(await link(billing, as)), /^contact-invoice:billing:link binds a record of ops: the actor holds no mandate for edit-contact over ops's records/)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('ops-lead', circle.assembly(), 'edit-contact', 'm-2026-102/2', '2026-01-01', 'ops')`,
  )
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ('ops', $1, 'ops-lead')`, [actor])
  const out = await link(billing, as)
  assert.equal(out.state, 'settled', reason(out))
  assert.equal(out.state === 'settled' && out.value.circle, 'web')
})
