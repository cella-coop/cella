// The bills alone, on a database holding only the app's core and this
// feat: a bill is numbered and adds up line by line, as the VAT core
// library counts it; it merges by its supplier's reference, moves only
// along its lifecycle and keeps its figures and lines; and the guards
// refuse a write that did not do what it says; and its handlers write
// what evolve leaves, refusing before the append what its lifecycle or
// its rules refuse. Run by `cella test slice bill`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { atomic, base, holding, lending, lent, single, type Called, type Db, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { priced } from '@cella/org-vat'
import { actions, replay, type Acted, type Incoming, type Recorded } from '../shared/models/index.ts'
import { approve, pay, record as recordBill } from '../server/handlers/bill.ts'
import { saveBody } from '../server/handlers/body.ts'
import { postgres } from '../server/drivers/pg/bills.ts'
import { logged } from '../server/drivers/pg/replay.ts'
import type { Open } from '../server/ports/index.ts'

const db = new pg.Client()
const julien = 'julien@lanterne.example'
const camille = 'camille@lanterne.example'

const refused = async (run: () => Promise<unknown>, says: RegExp) => {
  await db.query('BEGIN')
  try {
    await assert.rejects(run(), (e: Error & { code?: string }) => {
      assert.equal(e.code, '09000', e.message)
      assert.match(e.message, says)
      return true
    })
  } finally {
    await db.query('ROLLBACK')
  }
}

const guard = async (fn: string, payload: object) =>
  (await db.query<{ r: string | null }>(`SELECT bill.${fn}($1) AS r`, [payload])).rows[0].r

// Records a bill as the record handler does, its amounts from its lines
// by `priced`, inside one transaction so the deferred check runs at its
// end.
const lines = [
  { description: 'Paper, a ream', quantity: '40', unit_price: 3000, vat_rate: 2000 },
  { description: 'Delivery', quantity: '1', unit_price: 2550, vat_rate: 550 },
  { description: 'Tax-free postage', quantity: '3', unit_price: 199, vat_rate: 0 },
]
const record = (reference: string, circle: string | null = null) =>
  db.query<{ id: string; net: string; vat: string; total: string }>(
    `WITH lines AS (${priced('$2')}),
     sums AS (SELECT sum(amount)::bigint AS net, sum(vat)::bigint AS vat FROM lines),
     made AS (
       INSERT INTO bill.bill (supplier, reference, issued, due, label, category, net, vat, total, recorded, recorder, circle)
       SELECT 'Imprimerie du Parc', $1, '2026-10-16', '2026-11-15', 'Paper stock', '606',
              cella.amount(net), cella.amount(vat), cella.amount(net + vat), '2026-10-24', $3, coalesce($4, circle.assembly())
       FROM sums RETURNING *
     ),
     lined AS (
       INSERT INTO bill.line (bill, circle, n, description, quantity, unit_price, amount, vat_rate)
       SELECT made.id, made.circle, n, description, quantity, cella.amount(unit_price), cella.amount(amount), vat_rate FROM made, lines
     )
     SELECT id, cella.minor(net) AS net, cella.minor(vat) AS vat, cella.minor(total) AS total FROM made`,
    [reference, JSON.stringify(lines), julien, circle],
  )

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-10-24'`)
})

after(async () => {
  await db.end()
})

test('only the app\'s core and this feat are migrated', async () => {
  const { rows } = await db.query(`SELECT nspname FROM pg_namespace WHERE nspname IN ('invoice', 'transaction', 'bill_transaction')`)
  assert.deepEqual(rows, [])
})

test('a bill is numbered and adds up line by line, its VAT by rate summing to its VAT', async () => {
  const { rows } = await record('FA-2026-1187')
  // 40 × 30 € and 25,50 € and 3 × 1,99 €; VAT 240 € and 1,40 € (25,50 at
  // 5,5 % is 1,4025, rounded to the cent).
  assert.deepEqual(rows[0], { id: 'bi-0001', net: '123147', vat: '24140', total: '147287' })
  const taxed = await db.query('SELECT rate::text AS rate, base::text AS base, tax::text AS tax FROM bill.taxed t WHERE t.bill = $1 ORDER BY t.rate', ['bi-0001'])
  assert.deepEqual(taxed.rows, [
    { rate: '0.00', base: '597', tax: '0' },
    { rate: '5.50', base: '2550', tax: '140' },
    { rate: '20.00', base: '120000', tax: '24000' },
  ])
})

test('a bill whose lines do not make its net or its VAT is refused', async () => {
  await refused(
    () => db.query(`
      WITH made AS (
        INSERT INTO bill.bill (supplier, reference, issued, due, label, category, net, vat, total, recorded, recorder)
        VALUES ('Atelier Lumen', 'LOY-2026-10', '2026-10-01', '2026-10-31', 'Rent', '613', cella.amount(90000), cella.amount(18100), cella.amount(108100), '2026-10-24', $1)
        RETURNING id
      )
      INSERT INTO bill.line (bill, n, description, quantity, unit_price, amount, vat_rate)
      SELECT id, 1, 'Rent', 1, cella.amount(90000), cella.amount(90000), 20 FROM made`, [julien]).then(() => db.query('SET CONSTRAINTS ALL IMMEDIATE')),
    /the lines' VAT makes 18000 cents, the bill 18100/,
  )
})

test('the same supplier\'s reference is one bill', async () => {
  await assert.rejects(record('FA-2026-1187'), (e: Error & { code?: string }) => e.code === '23505')
})

test('a bill moves only along its lifecycle, and its figures and lines never change', async () => {
  await refused(() => db.query(`UPDATE bill.bill SET status = 'paid', paid = '2026-10-24' WHERE id = 'bi-0001'`), /bi-0001 is recorded, and cannot become paid/)
  await refused(() => db.query(`UPDATE bill.bill SET label = 'Something else' WHERE id = 'bi-0001'`), /bi-0001 was recorded: its figures never change/)
  await refused(
    () => db.query(`UPDATE bill.bill SET status = 'approved', approved = '2026-10-24', approver = $1, due = '2026-12-31' WHERE id = 'bi-0001'`, [camille]),
    /bi-0001 was recorded: its figures never change/,
  )
  await refused(() => db.query(`UPDATE bill.line SET description = 'Card' WHERE bill = 'bi-0001' AND n = 1`), /the lines of bi-0001 never change once recorded/)
  await refused(() => db.query(`DELETE FROM bill.bill WHERE id = 'bi-0001'`), /bi-0001 was recorded and is never deleted/)
})

test('the guards refuse a write that did not do what it says, and an approval by the bill\'s recorder', async () => {
  // Outside a write there is no actor, so no record is this write's; a
  // merge names a bill recorded before.
  assert.equal(await guard('records', { bill: 'bi-0001', merged: false }), 'the write did not record bi-0001, by its actor on its day. Record a new bill, or merge into one recorded before.')
  assert.equal(await guard('records', { bill: 'bi-0001', merged: true }), null)
  assert.equal(await guard('records', { bill: 'bi-0099' }), 'no bill bi-0099. Name a bill the coop holds.')
  assert.equal(await guard('approves', { bill: 'bi-0001', amount: 147287 }), 'the write did not approve the bill on its day. Approve a recorded bill.')

  await db.query('BEGIN')
  await db.query(`UPDATE bill.bill SET status = 'approved', approved = '2026-10-24', approver = $1 WHERE id = 'bi-0001'`, [julien])
  assert.equal(await guard('approves', { bill: 'bi-0001', amount: 147287 }), 'who recorded bi-0001 may not approve it too. Ask another approver.')
  await db.query('ROLLBACK')

  await db.query(`UPDATE bill.bill SET status = 'approved', approved = '2026-10-24', approver = $1 WHERE id = 'bi-0001'`, [camille])
  assert.equal(await guard('approves', { bill: 'bi-0001', amount: 147287 }), 'the write did not approve bi-0001 by its actor. Approve it as yourself.')
  assert.equal(await guard('pays', { bill: 'bi-0001', amount: 147287 }), 'the write did not pay the bill on its day. Pay an approved bill.')
  await db.query(`UPDATE bill.bill SET status = 'paid', paid = '2026-10-24' WHERE id = 'bi-0001'`)
  assert.equal(await guard('pays', { bill: 'bi-0001', amount: 147287 }), null)
  assert.equal(await guard('pays', { bill: 'bi-0001', amount: 147000 }), 'bi-0001 comes to 147287 in minor units, not 147000. Name its whole amount.')
  await refused(() => db.query(`UPDATE bill.bill SET status = 'paid', paid = '2026-10-25' WHERE id = 'bi-0001'`), /bi-0001 is paid already/)
})

// Last, since what it numbers is not rolled back.
test('a bill is owned by the circle it names, the root where it names none, and its lines by its own', async () => {
  const owners = async (id: string) =>
    (await db.query('SELECT DISTINCT b.circle, l.circle AS line FROM bill.bill b JOIN bill.line l ON l.bill = b.id WHERE b.id = $1', [id])).rows
  await db.query('BEGIN')
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('brand', 'Brand')`)
  assert.deepEqual(await owners((await record('FA-ROOT')).rows[0].id), [{ circle: 'ag', line: 'ag' }])
  assert.deepEqual(await owners((await record('FA-BRAND', 'brand')).rows[0].id), [{ circle: 'brand', line: 'brand' }])
  await assert.rejects(record('FA-WBE', 'wbe'), /bill_circle_fkey/)
  await db.query('ROLLBACK')
})

// Its lines and totals are drawn in its own currency, the table handed
// it, never the base for a bill in another.
test('the bill\'s lines and totals are drawn in its currency', async () => {
  const { readFileSync } = await import('node:fs')
  const src = readFileSync(new URL('../client/components/Lines.svelte', import.meta.url), 'utf8')
  const tables = [...src.matchAll(/<Table [^>]*>/g)].map((m) => m[0])
  assert.ok(tables.length, 'its lines draw a table')
  for (const t of tables) {
    assert.match(t, /currency=\{data\.currency\}/, t)
  }
})

// The handlers, each a write signed by a member who holds its power in
// the root: a record and each move write the bill evolve leaves, which
// its entries replay to, row for row; a reference recorded again merges,
// before the load or since it; a move its lifecycle does not make and a
// write its rules refuse are refused before the append, an append over a
// bill another write moved since its load is refused, and a command on a
// bill its actor cannot read is refused as one on a bill not there.
const scope = 'handlers.example'
const recorder = 'recorder@handlers.example'
const approver = 'approver@handlers.example'
const stranger = 'stranger@handlers.example'
// A member's reads as the server lends them: each statement in a
// transaction of its own, as the app's role reading for the member, under
// every row-level policy; their write's transaction on the test's
// connection.
const lend = lending({ connect: async () => ({ query: ((text: string, values?: unknown[]) => db.query(text, values)) as Db['query'], release: () => {} }) }, 'cella_app')
const as = (actor: string): Deps => ({ db: lent((fn) => lend(actor, fn)).db, borrow: holding(db), actor, sign: signer(scope, actor, fixture(actor, 'laptop')) })
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : out.state)
const incoming = (reference: string): Incoming => ({
  supplier: 'Papeterie Handlers', reference, issued: '2026-10-20', label: 'Envelopes', category: '606',
  lines: [{ description: 'Envelopes, a box', quantity: '2.5', unit_price: 1200, vat_rate: 2000 }],
})

// The pg driver, each append it makes counted, and `after` run after each
// load or claim, as another write landing between the two: on the
// connection the port reads on, the reader's for a load and the write's
// transaction for a claim.
const counted = (after?: (tx: Db) => Promise<unknown>) => {
  const seen = { appends: 0 }
  const open: Open = (tx) => {
    const port = postgres(tx)
    return {
      ...port,
      claim: async (input) => {
        const claimed = await port.claim(input)
        await after?.(tx)
        return claimed
      },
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

test('the handlers sign in as members holding their powers in the root, which enables bill', async () => {
  await db.query(`SET cella.scope = '${scope}'`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Recorder'), ($2, 'Approver')`, [recorder, approver])
  for (const who of [recorder, approver]) {
    await db.query(`INSERT INTO person.device (key, alg, address, label, enrolled) VALUES (decode($1, 'hex'), 'ed25519', $2, 'laptop', '2025-01-01')`, [(await fixture(who, 'laptop')).key, who])
  }
  const root = (await db.query<{ id: string }>('SELECT circle.assembly() AS id')).rows[0].id
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('handlers-staff', $1, 'Staff')`, [root])
  for (const power of ['record-bill', 'approve-bill', 'pay-supplier']) {
    await db.query(`INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES ('handlers-staff', $1, $2, $3, '2025-01-01')`, [root, power, `m-test/${power}`])
  }
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ($1, $2, 'handlers-staff'), ($1, $3, 'handlers-staff')`, [root, recorder, approver])
  await db.query(`INSERT INTO circle.enabled_feature (circle, feat) VALUES ($1, 'bill')`, [root])
})

test('each handler writes the bill evolve leaves, which its entries replay to, row for row', async () => {
  const { open } = counted()
  const made = settledOf<Recorded>(await once(recordBill, incoming('HD-1'), as(recorder), open))
  // 2.5 × 12 €, and 20 % VAT on it.
  assert.deepEqual({ ...made, bill: '' }, { bill: '', circle: 'ag', currency: 'EUR', net: 3000, vat: 600, total: 3600, merged: false })
  const again = settledOf<Recorded>(await once(recordBill, incoming('HD-1'), as(recorder), open))
  assert.deepEqual(again, { ...made, merged: true }, 'the same reference merges into the bill recorded')
  const approved = settledOf<Acted>(await once(approve, { bill: made.bill }, as(approver), open))
  assert.deepEqual(approved, { bill: made.bill, circle: made.circle, currency: made.currency, amount: 3600, day: '2026-10-24' })
  settledOf(await once(pay, { bill: made.bill }, as(approver), open))
  const evolved = replay(await logged(db), base).get(made.bill)
  const { rows } = await db.query(
    `SELECT b.circle, b.id, b.supplier, b.reference, to_char(b.issued, 'YYYY-MM-DD') AS issued, to_char(b.due, 'YYYY-MM-DD') AS due,
       b.label, b.category, b.currency, cella.minor(b.net)::float8 AS net, cella.minor(b.vat)::float8 AS vat,
       cella.minor(b.total)::float8 AS total, b.status, to_char(b.recorded, 'YYYY-MM-DD') AS recorded, b.recorder,
       to_char(b.approved, 'YYYY-MM-DD') AS approved, b.approver, to_char(b.paid, 'YYYY-MM-DD') AS paid
     FROM bill.bill b WHERE b.id = $1`,
    [made.bill],
  )
  assert.deepEqual(evolved, rows[0])
  assert.equal(rows[0].due, '2026-11-19', 'due thirty days after the day it bears')
  const lines = await db.query(`SELECT n, quantity::text AS quantity, cella.minor(amount)::float8 AS amount FROM bill.line WHERE bill = $1`, [made.bill])
  assert.deepEqual(lines.rows, [{ n: 1, quantity: '2.500', amount: 3000 }])
})

test('a reference another write recorded since the load merges into that bill', async () => {
  // The other write lands once, after the first claim, so the claim the
  // handler makes again finds it.
  let landed = false
  const { open, seen } = counted(async (tx) => {
    if (landed) {
      return
    }
    landed = true
    await tx.query(
      `WITH made AS (
         INSERT INTO bill.bill (supplier, reference, issued, due, label, category, net, vat, total, recorded, recorder)
         VALUES ('Papeterie Handlers', 'HD-RACE', '2026-10-20', '2026-11-19', 'Envelopes', '606', cella.amount(3000), cella.amount(600), cella.amount(3600), '2026-10-24', $1)
         RETURNING id
       )
       INSERT INTO bill.line (bill, n, description, quantity, unit_price, amount, vat_rate)
       SELECT id, 1, 'Envelopes, a box', 2.5, cella.amount(1200), cella.amount(3000), 20 FROM made`,
      [julien],
    )
  })
  const merged = settledOf<Recorded>(await once(recordBill, incoming('HD-RACE'), as(recorder), open))
  assert.equal(merged.merged, true)
  assert.equal(seen.appends, 1, 'its append inserted nothing')
  assert.equal((await db.query('SELECT count(*)::int AS n FROM bill.bill WHERE reference = $1', ['HD-RACE'])).rows[0].n, 1)
})

test('a move its lifecycle does not make, and a write its rules refuse, are refused before the append', async () => {
  const { open, seen } = counted()
  const made = settledOf<Recorded>(await once(recordBill, incoming('HD-2'), as(recorder), open))
  seen.appends = 0
  assert.equal(reason(await once(pay, { bill: made.bill }, as(approver), open)), `${made.bill} is recorded, and cannot become paid`)
  assert.equal(reason(await once(approve, { bill: made.bill }, as(recorder), open)), `who recorded ${made.bill} may not approve it too. Ask another approver.`)
  assert.equal(reason(await once(approve, { bill: 'bi-9999' }, as(approver), open)), 'no bill bi-9999. Name a bill the coop holds.')
  settledOf(await once(approve, { bill: made.bill }, as(approver), open))
  seen.appends = 0
  assert.equal(reason(await once(approve, { bill: made.bill }, as(approver), open)), `${made.bill} is approved already`)
  assert.equal(seen.appends, 0, 'no refused write reached the append')
})

test('an append over a bill another write moved since its load is refused', async () => {
  const made = settledOf<Recorded>(await once(recordBill, incoming('HD-3'), as(recorder), postgres))
  const { open } = counted(() => db.query(`UPDATE bill.bill SET status = 'approved', approved = '2026-10-24', approver = $2 WHERE id = $1`, [made.bill, approver]))
  assert.equal(reason(await once(approve, { bill: made.bill }, as(approver), open)), `${made.bill} moved on since it was read`)
  assert.equal((await db.query<{ status: string }>('SELECT status FROM bill.bill WHERE id = $1', [made.bill])).rows[0].status, 'approved', 'the other write stands')
})

test('a command on a bill its actor cannot read is refused as one on a bill not there, in the same words, before it writes anything', async () => {
  const { open, seen } = counted()
  const made = settledOf<Recorded>(await once(recordBill, incoming('HD-4'), as(recorder), open))
  seen.appends = 0
  const before = Number((await db.query<{ n: string }>('SELECT count(*) AS n FROM cella.log')).rows[0].n)
  assert.equal(reason(await once(approve, { bill: made.bill }, as(stranger), open)), `no bill ${made.bill}. Name a bill the coop holds.`)
  assert.equal(reason(await once(approve, { bill: 'bi-9999' }, as(stranger), open)), 'no bill bi-9999. Name a bill the coop holds.', 'the same words as a bill not there')
  assert.equal(reason(await once(pay, { bill: made.bill }, as(stranger), open)), `no bill ${made.bill}. Name a bill the coop holds.`)
  const saved = await saveBody([{ bill: made.bill, snapshot: new Uint8Array(), base: '', contributors: [stranger] }], as(stranger), open)
  assert.deepEqual(saved.refused, [{ item: 0, reason: `no bill ${made.bill}`, fix: 'Name a bill the coop holds.' }])
  assert.equal(seen.appends, 0, 'no refused write reached the append')
  assert.equal(Number((await db.query<{ n: string }>('SELECT count(*) AS n FROM cella.log')).rows[0].n), before, 'nothing is logged')
  settledOf(await once(approve, { bill: made.bill }, as(approver), open))
})

// A call of several items is one entry, signed once (architecture/record-changes.md,
// "Plural calls"): a record of several stands item by item, an approval
// or a payment of several whole, and its refusals are named by place with
// their reasons and fixes.
const entries = async () => Number((await db.query<{ n: string }>('SELECT count(*) AS n FROM cella.log')).rows[0].n)
const statusOf = async (id: string) => (await db.query<{ status: string }>('SELECT status FROM bill.bill WHERE id = $1', [id])).rows[0]?.status

test('a record of several is one entry, each bill in its place, a reference repeated in the call merging into the first', async () => {
  const before = await entries()
  const out = await recordBill([incoming('HD-P1'), incoming('HD-P2'), incoming('HD-P1')], as(recorder), postgres)
  assert.deepEqual(out.refused, [])
  assert.equal(out.applied.length, 3)
  assert.equal(out.applied[2].bill, out.applied[0].bill, 'the second record of HD-P1 merges into the first')
  assert.deepEqual(out.applied.map((a) => a.merged), [false, false, true])
  assert.equal(await entries(), before + 1, 'the call is one entry')
  const { rows } = await db.query<{ form: { $call: unknown[] } }>('SELECT form FROM cella.log WHERE n = $1', [out.entry])
  assert.equal(rows[0].form.$call.length, 3, 'the entry holds every item in its place')
  const evolved = replay(await logged(db), base)
  for (const made of out.applied) {
    assert.equal(evolved.get(made.bill)?.status, 'recorded', `${made.bill} replays from the call's entry`)
  }
})

test('an approval of several with any item refused applies none, refuses every item by its place, and is no entry', async () => {
  const { applied: [mine] } = await recordBill([incoming('HD-P3')], as(approver), postgres)
  const { applied: [theirs] } = await recordBill([incoming('HD-P4')], as(recorder), postgres)
  const before = await entries()
  const whole = await approve([{ bill: theirs.bill }, { bill: mine.bill }], as(approver), postgres)
  assert.deepEqual(whole, {
    applied: [],
    refused: [
      { item: 0, reason: 'the call is atomic and item 1 was refused', fix: 'Fix item 1, or call without it.' },
      { item: 1, reason: `who recorded ${mine.bill} may not approve it too`, fix: 'Ask another approver.' },
    ],
    entry: null,
  }, 'the item rolled back with the call is refused by the call\'s reason, the one that rolled it back by its rule\'s reason and fix')
  assert.equal(await entries(), before, 'nothing applied, so nothing is logged')
  assert.equal(await statusOf(theirs.bill), 'recorded', 'the item its rules let stand was rolled back with the call')
  const both = await approve([{ bill: theirs.bill }], as(approver), postgres)
  assert.equal(both.applied.length, 1)
  assert.equal(await statusOf(theirs.bill), 'approved')
})

test('a command declares whether a call is atomic, and a caller asking otherwise is refused before it signs', async () => {
  assert.equal(atomic(actions['bill:bill:record']), false)
  assert.equal(atomic(actions['bill:bill:approve']), true)
  assert.equal(atomic(actions['bill:bill:pay']), true)
  assert.equal(atomic(actions['bill:body:save']), true)
  await assert.rejects(pay([{ bill: 'bi-9999' }], as(approver), postgres, { atomic: false }), /declares atomic true, not its caller's choice/)
})
