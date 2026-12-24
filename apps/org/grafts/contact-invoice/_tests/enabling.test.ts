// contact-invoice's link judged by core's guard of enabling, on a database
// holding the app's core, the contact and invoice feats and this graft:
// an invoice of Web's linked to its client is refused while Web enables
// neither contact nor invoice, then while it enables contact alone, each
// refusal naming the feature and Web, the contact's saying the link binds
// a record of Web's, and settles once it enables both,
// its entry naming the invoice's circle. Run by `cella test slice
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
const enable = (circle: string, feat: string) => db.query('INSERT INTO circle.enabled_feature (circle, feat) VALUES ($1, $2)', [circle, feat])
const refusal = (feat: string, circle: string, enables: string, bound = false) =>
  new RegExp(`^${bound ? `contact-invoice:billing:link binds a record of ${circle}: ` : ''}${feat} is not enabled in ${circle}, which enables ${enables}: enabling ${feat} in ${circle} \\(enable-feature, arrange-features\\) would allow it$`)

before(async () => {
  await db.connect()
  // Core's guard of enabling alone judges the write: every other guard on
  // it, the power's among them, is dropped, so what refuses it is what
  // the circle enables.
  await db.query(`DELETE FROM cella.guard WHERE op = 'contact-invoice:billing:link' AND fn <> 'circle.enabling(jsonb)'::regprocedure`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web')`)
  await db.query(`INSERT INTO contact.contact (circle, id, name, client) VALUES ('web', 'halles', 'Les Halles Paysannes', 'active')`)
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

test("an invoice of Web's is linked to its client only once Web enables contact and invoice", async () => {
  const c = 'web'
  assert.match(reason(await link({ invoice: 'F-2026-0001', contact: 'halles' }, as)), refusal('contact', c, 'no feature', true))
  await enable(c, 'contact')
  assert.match(reason(await link({ invoice: 'F-2026-0001', contact: 'halles' }, as)), refusal('invoice', c, 'contact'))
  await enable(c, 'invoice')
  const out = await link({ invoice: 'F-2026-0001', contact: 'halles' }, as)
  assert.equal(out.state, 'settled', reason(out))
  assert.equal(out.state === 'settled' && out.value.circle, c)
})
