// invoice-project's link judged by core's guard of enabling, on a database
// holding the app's core, the invoice and project feats and this graft:
// an invoice of Web's named as a project's is refused while Web enables
// neither invoice nor project, then while it enables invoice alone, each
// refusal naming the feature and Web, the project's saying the charge
// binds a record of Web's, and settles once it enables both,
// its entry naming the invoice's circle; named again, it moves to the
// project named, and an invoice not there is refused before anything is
// written. Run by `cella test slice invoice-project`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import * as api from '../server/api/index.ts'
import { charged } from '../server/drivers/pg/charge.ts'

// The graft's link, called with one item, answering its write's outcome.
const link = single(api.linkInvoice)

const db = new pg.Client()
const scope = 'test.example'
const actor = 'julien@test.example'
const as: Deps = { db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) }
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)
const enable = (circle: string, feat: string) => db.query('INSERT INTO circle.enabled_feature (circle, feat) VALUES ($1, $2)', [circle, feat])
const refusal = (feat: string, circle: string, enables: string, bound = false) =>
  new RegExp(`^${bound ? `invoice-project:invoice:link binds a record of ${circle}: ` : ''}${feat} is not enabled in ${circle}, which enables ${enables}: enabling ${feat} in ${circle} \\(enable-feature, arrange-features\\) would allow it$`)

before(async () => {
  await db.connect()
  // Core's guard of enabling alone judges the write: every other guard on
  // it, the power's among them, is dropped, so what refuses it is what
  // the circle enables.
  await db.query(`DELETE FROM cella.guard WHERE op = 'invoice-project:invoice:link' AND fn <> 'circle.enabling(jsonb)'::regprocedure`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web')`)
  await db.query(`INSERT INTO project.project (circle, id, title, started) VALUES ('web', 'shop', 'Online shop', '2026-09-01'), ('web', 'fair', 'Book fair', '2026-09-01')`)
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

test("an invoice of Web's is named a project's only once Web enables invoice and project", async () => {
  const c = 'web'
  assert.match(reason(await link({ invoice: 'F-2026-0001', project: 'shop' }, as)), refusal('invoice', c, 'no feature'))
  await enable(c, 'invoice')
  assert.match(reason(await link({ invoice: 'F-2026-0001', project: 'shop' }, as)), refusal('project', c, 'invoice', true))
  await enable(c, 'project')
  const out = await link({ invoice: 'F-2026-0001', project: 'shop' }, as)
  assert.equal(out.state, 'settled', reason(out))
  assert.equal(out.state === 'settled' && out.value.circle, c)
})

test('an invoice named again moves to the project named, and one not there is refused before anything is written', async () => {
  const out = await link({ invoice: 'F-2026-0001', project: 'fair' }, as)
  assert.equal(out.state, 'settled', reason(out))
  assert.deepEqual(out.state === 'settled' && out.value, { invoice: 'F-2026-0001', project: 'fair', circle: 'web' })
  assert.deepEqual((await db.query(`SELECT invoice, project FROM invoice_project.charge`)).rows, [{ invoice: 'F-2026-0001', project: 'fair' }])
  assert.equal(reason(await link({ invoice: 'F-2099-0404', project: 'fair' }, as)), 'no invoice F-2099-0404')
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

test('the projects an invoice may bill read as their reader: one who reads no project reads none', async () => {
  assert.deepEqual((await charged(db, ['F-2026-0001']))[0].projects.map((p) => p.id), ['fair', 'shop'])
  assert.deepEqual(await asNobody(() => charged(db, ['F-2026-0001'])), [{ project: null, projects: [] }])
})
