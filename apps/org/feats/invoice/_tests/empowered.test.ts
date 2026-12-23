// invoice's sending judged by core's guard of the power, on a database
// holding the app's core and the invoice feat: the sending names the
// invoice's circle, read from the invoice, and the guard judges it over
// that circle, so an invoice of Web's is sent under a mandate of
// issue-invoice scoped to Web, and refused under one scoped to Brand or
// to the root. Run by `cella test slice invoice`.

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
const as = (actor: string): Deps => ({ db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) })
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)

before(async () => {
  await db.connect()
  // Core's guard of the power alone judges the sending: the guard of
  // enabling, and every other, is dropped, so what refuses it is the
  // scope of the actor's mandate.
  await db.query(`DELETE FROM cella.guard WHERE op = 'invoice:invoice:send' AND fn <> 'circle_person.empowered(jsonb)'::regprocedure`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web'), ('brand', 'Brand')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ('yusuf@test.example', 'Yusuf'), ('hugo@test.example', 'Hugo'), ('camille@test.example', 'Camille')`)
  await db.query(
    `INSERT INTO circle.role (id, circle, name) VALUES ('web-ops', 'web', 'Web ops'), ('brand-ops', 'brand', 'Brand ops'), ('root-ops', circle.assembly(), 'Root ops')`,
  )
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('web-ops', circle.assembly(), 'issue-invoice', 'm-2026-101/1', '2026-01-01', 'web'),
       ('brand-ops', circle.assembly(), 'issue-invoice', 'm-2026-101/2', '2026-01-01', 'brand'),
       ('root-ops', circle.assembly(), 'issue-invoice', 'm-2026-101/3', '2026-01-01', circle.assembly())`,
  )
  await db.query(
    `INSERT INTO circle.tenure (circle, holder, role) VALUES
       ('web', 'yusuf@test.example', 'web-ops'), ('brand', 'hugo@test.example', 'brand-ops'), (circle.assembly(), 'camille@test.example', 'root-ops')`,
  )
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

test("an invoice of Web's is sent under a mandate scoped to Web, never one scoped to Brand or the root", async () => {
  const input = { invoice: 'F-2026-0001' }
  assert.match(reason(await send(input, as('hugo@test.example'))), /^the actor holds issue-invoice by no mandate covering web's records: mandate \d+ grants it to brand-ops in brand over brand's records/)
  assert.match(reason(await send(input, as('camille@test.example'))), /^the actor holds issue-invoice by no mandate covering web's records: mandate \d+ grants it to root-ops in ag over ag's records/)
  const out = await send(input, as('yusuf@test.example'))
  assert.equal(out.state, 'settled', reason(out))
  assert.equal(out.state === 'settled' && out.value.circle, 'web')
})
