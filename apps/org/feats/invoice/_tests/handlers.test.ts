// Invoice's handlers on a database holding the app's core and this feat,
// each a write signed by a member who holds its power in the root: an
// issue, a send, a payment and a void write the invoice evolve leaves,
// which their entries replay to, row for row; a send of a voided invoice
// appends nothing, a write of no invoice and a second void are refused
// before the append, a payment in another currency than its invoice's is
// refused, and an append over an invoice another write sent
// since its load is refused. An issue of several is one entry, each
// invoice numbered in its place; a void of several stands or falls whole.
// Run by `cella test slice invoice`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { atomic, base, single, type Called, type Db, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { actions, replay, type Issue, type Issued, type Paid, type Sent, type Voided } from '../shared/models/index.ts'
import { issue } from '../server/handlers/issue.ts'
import { send } from '../server/handlers/send.ts'
import { payment } from '../server/handlers/payment.ts'
import { annul } from '../server/handlers/void.ts'
import { postgres } from '../server/drivers/pg/invoices.ts'
import { logged } from '../server/drivers/pg/replay.ts'
import type { Open } from '../server/ports/index.ts'

const db = new pg.Client()
const scope = 'handlers.example'
const clerk = 'clerk@handlers.example'
const as = (actor: string): Deps => ({ db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) })
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : out.state)
const issuing: Issue = {
  series: 'H-2026', bill_to: 'Les Halles Paysannes', bill_address: '12 rue des Halles\nMontreuil', label: 'Posters',
  lines: [{ description: 'Posters', quantity: '2.5', unit_price: 1200, vat_rate: 2000 }],
}

// The pg driver, each append it makes counted, and `after` run after each
// load, as another write landing between the two.
const counted = (after?: (tx: Db) => Promise<unknown>) => {
  const seen = { appends: 0 }
  const open: Open = (tx) => {
    const port = postgres(tx)
    return {
      ...port,
      load: async (id) => {
        const loaded = await port.load(id)
        await after?.(tx)
        return loaded
      },
      append: async (...args) => {
        seen.appends++
        return port.append(...args)
      },
    }
  }
  return { open, seen }
}

// A command called with one item, answering its write's outcome.
const once = <I, T>(command: (items: I[], deps: Deps, open: Open) => Promise<Called<T>>, input: I, deps: Deps, open: Open) => single(command, open)(input, deps)

const settledOf = <T>(out: { state: string; reason?: string; value?: T }): T => {
  assert.equal(out.state, 'settled', reason(out))
  return out.value as T
}

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // The coop holds no particulars here, so `invoice.identified`, which
  // its own slice test holds, would refuse every issue.
  await db.query(`DELETE FROM cella.guard WHERE fn = 'invoice.identified(jsonb)'::regprocedure`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Clerk')`, [clerk])
  await db.query(`INSERT INTO person.device (key, address, label, enrolled) VALUES (decode($1, 'hex'), $2, 'laptop', '2025-01-01')`, [(await fixture(clerk, 'laptop')).key, clerk])
  const root = (await db.query<{ id: string }>('SELECT circle.assembly() AS id')).rows[0].id
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('handlers-clerk', $1, 'Clerk')`, [root])
  for (const power of ['issue-invoice', 'record-receipt']) {
    await db.query(`INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES ('handlers-clerk', $1, $2, $3, '2025-01-01')`, [root, power, `m-test/${power}`])
  }
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ($1, $2, 'handlers-clerk')`, [root, clerk])
  await db.query(`INSERT INTO circle.enabled_feature (circle, feat) VALUES ($1, 'invoice')`, [root])
  await db.query(`INSERT INTO invoice.series (name, next) VALUES ('H-2026', 1)`)
})

after(async () => {
  await db.end()
})

test('each handler writes the invoice evolve leaves, which its entries replay to, row for row', async () => {
  const { open, seen } = counted()
  const first = settledOf<Issued>(await once(issue, issuing, as(clerk), open))
  // 2.5 × 12 €, and 20 % VAT on it.
  assert.deepEqual(first, { invoice: 'H-2026-0001', issued: '2026-10-24', currency: 'EUR', net: 3000, vat: 600, total: 3600, circle: 'ag' })
  const sent = settledOf<Sent>(await once(send, { invoice: first.invoice }, as(clerk), open))
  assert.deepEqual(sent, { invoice: first.invoice, sent: '2026-10-24', circle: 'ag' })
  seen.appends = 0
  assert.equal(settledOf<Sent>(await once(send, { invoice: first.invoice }, as(clerk), open)).sent, '2026-10-24', 'sending twice keeps the first day')
  const paid = settledOf<Paid>(await once(payment, { invoice: first.invoice, at: '2026-10-24', amount: 3600, reference: 'VIR-H1' }, as(clerk), open))
  assert.equal(paid.merged, false)
  const second = settledOf<Issued>(await once(issue, issuing, as(clerk), open))
  assert.equal(second.invoice, 'H-2026-0002')
  const voided = settledOf<Voided>(await once(annul, { invoice: second.invoice, reason: 'Wrong rate' }, as(clerk), open))
  assert.deepEqual(voided, { invoice: second.invoice, voided: '2026-10-24', circle: 'ag' })
  seen.appends = 0
  assert.equal(settledOf<Sent>(await once(send, { invoice: second.invoice }, as(clerk), open)).sent, null, 'a voided invoice is not sent')
  assert.equal(seen.appends, 0, 'a send that changes nothing appends nothing')

  const state = replay(await logged(db), base)
  const { rows } = await db.query(
    `SELECT i.id, i.series, i.number, to_char(i.issued, 'YYYY-MM-DD') AS issued, to_char(i.due, 'YYYY-MM-DD') AS due, i.seller, i.label,
       i.currency, cella.minor(i.net)::float8 AS net, cella.minor(i.vat)::float8 AS vat, cella.minor(i.total)::float8 AS total,
       to_char(i.sent, 'YYYY-MM-DD') AS sent, to_char(i.voided, 'YYYY-MM-DD') AS voided
     FROM invoice.invoice i ORDER BY i.id`,
  )
  assert.equal(rows.length, 2)
  for (const row of rows) {
    const { bill_to, bill_address, reason: why, ...evolved } = state.get(row.id)!
    assert.deepEqual(evolved, row)
    assert.ok(bill_to.commitment && bill_address?.commitment, 'the name and address billed stand as their commitments')
    assert.equal(why === null, row.voided === null)
  }
  assert.equal(rows[0].due, '2026-11-23', 'due thirty days after issue')
  const lines = await db.query(`SELECT n, quantity::text AS quantity, vat_rate::text AS vat_rate, cella.minor(amount)::float8 AS amount FROM invoice.line WHERE invoice = $1`, [first.invoice])
  assert.deepEqual(lines.rows, [{ n: 1, quantity: '2.500', vat_rate: '20.00', amount: 3000 }])
  const kept = await db.query<{ bill_to: string; reason: string | null }>('SELECT bill_to, reason FROM invoice.invoice ORDER BY id')
  assert.deepEqual(kept.rows, [{ bill_to: 'Les Halles Paysannes', reason: null }, { bill_to: 'Les Halles Paysannes', reason: 'Wrong rate' }])
})

test('a write of no invoice, and a second void, are refused before the append', async () => {
  const { open, seen } = counted()
  const made = settledOf<Issued>(await once(issue, issuing, as(clerk), open))
  settledOf(await once(annul, { invoice: made.invoice, reason: 'Wrong client' }, as(clerk), open))
  seen.appends = 0
  assert.equal(reason(await once(annul, { invoice: made.invoice, reason: 'Again' }, as(clerk), open)), `${made.invoice} was voided on 2026-10-24`)
  assert.equal(reason(await once(send, { invoice: 'H-2026-9999' }, as(clerk), open)), 'no invoice H-2026-9999')
  assert.equal(reason(await once(annul, { invoice: 'H-2026-9999', reason: 'None' }, as(clerk), open)), 'no invoice H-2026-9999')
  assert.equal(reason(await once(payment, { invoice: 'H-2026-9999', at: '2026-10-24', amount: 100, reference: 'VIR-NONE' }, as(clerk), open)), 'no invoice H-2026-9999')
  assert.equal(seen.appends, 0, 'no refused write reached the append')
})

test('a payment naming another currency than its invoice\'s is refused, and one naming its own records', async () => {
  const { open } = counted()
  const made = settledOf<Issued>(await once(issue, issuing, as(clerk), open))
  const other = 'CHF'
  assert.equal(
    reason(await once(payment, { invoice: made.invoice, at: '2026-10-24', amount: 100, currency: other, reference: 'VIR-OTHER' }, as(clerk), open)),
    `${made.invoice} is owed in ${base}, and this payment is in ${other}. record it in ${base}`,
  )
  const paid = settledOf<Paid>(await once(payment, { invoice: made.invoice, at: '2026-10-24', amount: 100, currency: base, reference: 'VIR-OWN' }, as(clerk), open))
  assert.equal(paid.merged, false)
})

test('an append over an invoice another write sent since its load is refused', async () => {
  const made = settledOf<Issued>(await once(issue, issuing, as(clerk), postgres))
  const { open } = counted((tx) => tx.query(`UPDATE invoice.invoice SET sent = cella.verdict_date() WHERE id = $1`, [made.invoice]))
  assert.equal(reason(await once(send, { invoice: made.invoice }, as(clerk), open)), `${made.invoice} moved on since it was read`)
  assert.equal(reason(await once(annul, { invoice: made.invoice, reason: 'Late' }, as(clerk), open)), `${made.invoice} moved on since it was read`)
  const { rows } = await db.query<{ sent: string | null; voided: string | null }>('SELECT sent, voided FROM invoice.invoice WHERE id = $1', [made.invoice])
  assert.deepEqual(rows[0], { sent: null, voided: null }, 'the refusal rolled the other write back with it')
})

// A call of several items is one entry, signed once (architecture.md,
// "Plural calls"): an issue of several stands item by item, a void of
// several whole, and its refusals are named by place with their reasons
// and fixes.
const entries = async () => Number((await db.query<{ n: string }>('SELECT count(*) AS n FROM cella.log')).rows[0].n)
const nextOf = async () => (await db.query<{ next: number }>(`SELECT next FROM invoice.series WHERE name = 'H-2026'`)).rows[0].next

test('an issue of several is one entry, each invoice numbered in its place, a refused one spending no number', async () => {
  const before = await entries()
  const next = await nextOf()
  const out = await issue([issuing, { ...issuing, series: 'H-NONE' }, issuing], as(clerk), postgres)
  const number = (n: number) => `H-2026-${String(n).padStart(4, '0')}`
  assert.deepEqual(out.applied.map((a) => a.invoice), [number(next), number(next + 1)], 'the refused item spent no number, so the series keeps no gap')
  assert.deepEqual(out.refused, [{ item: 1, reason: 'no series H-NONE', fix: null }])
  assert.equal(await entries(), before + 1, 'the call is one entry')
  assert.equal(await nextOf(), next + 2)
  const { rows } = await db.query<{ form: { $call: unknown[] } }>('SELECT form FROM cella.log WHERE n = $1', [out.entry])
  assert.equal(rows[0].form.$call.length, 3, 'the entry holds every item in its place')
  const evolved = replay(await logged(db), base)
  for (const made of out.applied) {
    assert.equal(evolved.get(made.invoice)?.number, Number(made.invoice.slice(-4)), `${made.invoice} replays from the call's entry`)
  }
})

test('a void of several with any item refused applies none, refuses every item by its place, and is no entry', async () => {
  const { applied: [made] } = await issue([issuing], as(clerk), postgres)
  const before = await entries()
  const whole = await annul([{ invoice: made.invoice, reason: 'Wrong client' }, { invoice: 'H-2026-9999', reason: 'None' }], as(clerk), postgres)
  assert.deepEqual(whole, {
    applied: [],
    refused: [
      { item: 0, reason: 'the call is atomic and item 1 was refused', fix: 'Fix item 1, or call without it.' },
      { item: 1, reason: 'no invoice H-2026-9999', fix: null },
    ],
    entry: null,
  }, 'the item rolled back with the call is refused by the call\'s reason, the one that rolled it back by its own')
  assert.equal(await entries(), before, 'nothing applied, so nothing is logged')
  const voided = async () => (await db.query<{ voided: string | null }>('SELECT voided FROM invoice.invoice WHERE id = $1', [made.invoice])).rows[0].voided
  assert.equal(await voided(), null, 'the item that could stand was rolled back with the call')
  assert.equal((await annul([{ invoice: made.invoice, reason: 'Wrong client' }], as(clerk), postgres)).applied.length, 1)
  assert.notEqual(await voided(), null)
})

test('a command declares whether a call is atomic, and a caller asking otherwise is refused before it signs', async () => {
  assert.equal(atomic(actions['invoice:invoice:issue']), false)
  assert.equal(atomic(actions['invoice:invoice:send']), false)
  assert.equal(atomic(actions['invoice:invoice:payment']), false)
  assert.equal(atomic(actions['invoice:invoice:void']), true)
  assert.equal(atomic(actions['invoice:body:save']), true)
  await assert.rejects(annul([{ invoice: 'H-2026-9999', reason: 'None' }], as(clerk), postgres, { atomic: false }), /declares atomic true, not its caller's choice/)
  await assert.rejects(issue([issuing], as(clerk), postgres, { atomic: true }), /declares atomic false, not its caller's choice/)
})
