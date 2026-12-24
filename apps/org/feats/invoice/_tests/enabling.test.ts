// invoice's sending judged by core's guard of enabling, on a database
// holding the app's core and the invoice feat: the sending names the
// invoice's circle, read from the invoice, and a request naming another
// is refused as not what its member signed; an invoice of Web's sent is
// refused while Web enables no invoice and settles once it does. Run by
// `cella test slice invoice`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import * as api from '../server/api/index.ts'

// Invoice's send, called with one item, answering its write's outcome.
const send = single(api.send)

const db = new pg.Client()
const scope = 'test.example'
const actor = 'yusuf@test.example'
const as: Deps = { db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) }
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)
const enable = (circle: string, feat: string) => db.query('INSERT INTO circle.enabled_feature (circle, feat) VALUES ($1, $2)', [circle, feat])
const refusal = (feat: string, circle: string, enables: string) =>
  new RegExp(`^${feat} is not enabled in ${circle}, which enables ${enables}: enabling ${feat} in ${circle} \\(enable-feature, arrange-features\\) would allow it$`)

before(async () => {
  await db.connect()
  // Core's guard of enabling alone judges the sending: every other guard
  // on it, the power's among them, is dropped, so what refuses it is
  // what the circle enables.
  await db.query(`DELETE FROM cella.guard WHERE op = 'invoice:invoice:send' AND fn <> 'circle.enabling(jsonb)'::regprocedure`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web'), ('brand', 'Brand')`)
  await db.query(`INSERT INTO circle.enabled_feature (circle, feat) VALUES ('brand', 'invoice')`)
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

test("an invoice of Web's is sent only once Web enables invoices", async () => {
  const input = { invoice: 'F-2026-0001' }
  assert.match(reason(await send(input, as)), refusal('invoice', 'web', 'no feature'))
  await enable('web', 'invoice')
  const out = await send(input, as)
  assert.equal(out.state, 'settled', reason(out))
  assert.equal(out.state === 'settled' && out.value.circle, 'web')
  // A request naming Brand, which enables the feature, is refused: the
  // payload names the record's own circle, which the member did not sign.
  const brand = { ...input, circle: 'brand' }
  assert.match(reason(await send(brand, as)), /^the payload's circle is not what the member signed/)
})
