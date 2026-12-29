// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding the app's core and this feat, in a transaction
// rolled back after: the log folded by invoice's SQL folds and replayed
// by its evolve gives the same invoices, row for row, each commitment as
// the fold applies it; evolve keeps an invoice's first send and leaves a
// voided one unsent, refuses a second void, as the trigger refuses it,
// and refuses an issue there, off its series' numbering or whose figures
// do not make its total, and an event on an invoice not there; replay
// starts from the invoices the founding carried, their seller as the
// jsonb's text it carries, and an erasure of an
// invoice's books data takes its commitments, as the folds do. Run by
// `cella test slice invoice`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { base } from '@cella/org-db'
import { against } from '../server/drivers/pg/replay.ts'
import { evolve, replay as replayed, versions, type Entry, type Evolved } from '../shared/models/index.ts'

const db = new pg.Client()
const replay = (entries: Entry[]) => replayed(entries, base)
const julien = 'julien@evolved.example'
const ids = ['T-2041-0001', 'T-2041-0002', 'T-2041-0003']
const seller = { name: 'Lanterne', form: 'SCOP SARL', capital: null, siren: '000000000', rcs: 'Bobigny', vat: 'FR00000000000', seat: 'Montreuil' }
const lines = [
  { n: 1, description: 'Posters', quantity: '2.000', unit_price: 1000_00, amount: 2000_00, vat_rate: '20.00' },
  { n: 2, description: 'Delivery', quantity: '1.000', unit_price: 50_00, amount: 50_00, vat_rate: '20.00' },
]
const hex = (c: string) => ({ $commit: c.repeat(64) })

const entry = (n: number, op: string, payload: Record<string, unknown>, date = '2041-02-03'): Entry => ({ n, op, actor: julien, date, payload, v: versions })
const issue = (n: number, invoice: string, address: unknown = hex('a'), total = 2460_00) =>
  entry(n, 'invoice:invoice:issue', {
    invoice, issued: '2041-02-03', net: 2050_00, vat: 410_00, total, series: 'T-2041', due: '2041-03-05',
    label: 'Posters, spring', seller, priced: lines, bill_to: hex(String(n)), bill_address: address,
  })
const send = (n: number, invoice: string, sent: string | null) => entry(n, 'invoice:invoice:send', { invoice, sent }, sent ?? '2041-02-04')
const voids = (n: number, invoice: string, voided: string) => entry(n, 'invoice:invoice:void', { invoice, voided, reason: hex('c') }, voided)
const pay = (n: number, invoice: string) =>
  entry(n, 'invoice:invoice:payment', { invoice, payment: 990000 + n, receipt: 990100 + n, at: '2041-02-10', amount: 100_00, method: 'transfer', reference: `VIR-${n}`, merged: false })

// The fixture log: three invoices issued, the third billing no address;
// the first sent twice and paid, the second voided and then sent, the
// third left issued.
const log = (): Entry[] => [
  issue(1, 'T-2041-0001'),
  issue(2, 'T-2041-0002'),
  issue(3, 'T-2041-0003', null),
  send(4, 'T-2041-0001', '2041-02-04'),
  send(5, 'T-2041-0001', '2041-02-05'),
  pay(6, 'T-2041-0001'),
  voids(7, 'T-2041-0002', '2041-02-05'),
  send(8, 'T-2041-0002', null),
]

// Folds each entry by invoice's own fold, as `cella.fold_log` does.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    await db.query(`SELECT invoice.fold_${e.op.split(':')[2]}($1)`, [{ ...e, cause: null }])
  }
}

// The invoices as `invoice.invoice` holds them, as evolve makes them, each
// personal value the commitment the fold applied.
async function folded(): Promise<Evolved[]> {
  const { rows } = await db.query<Evolved>(
    `SELECT i.id, i.series, i.number, i.issued::text, i.due::text,
            (SELECT json_build_object('commitment', encode(c.commitment, 'hex'), 'n', c.n::int) FROM cella.commitment c
             WHERE c.field = 'invoice.invoice.bill_to' AND c.subject = i.id) AS bill_to,
            (SELECT json_build_object('commitment', encode(c.commitment, 'hex'), 'n', c.n::int) FROM cella.commitment c
             WHERE c.field = 'invoice.invoice.bill_address' AND c.subject = i.id) AS bill_address,
            i.seller, i.label, i.currency, cella.minor(i.net)::int AS net, cella.minor(i.vat)::int AS vat, cella.minor(i.total)::int AS total,
            i.sent::text, i.voided::text,
            (SELECT json_build_object('commitment', encode(c.commitment, 'hex'), 'n', c.n::int) FROM cella.commitment c
             WHERE c.field = 'invoice.invoice.reason' AND c.subject = i.id) AS reason
     FROM invoice.invoice i WHERE i.id = ANY($1) ORDER BY i.id`,
    [ids],
  )
  return rows
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await db.query(`INSERT INTO invoice.series (name, next) VALUES ('T-2041', 1)`)
  await fold(log())
  // Each invoice adds up to its lines, as its deferred trigger holds at commit.
  await db.query('SET CONSTRAINTS ALL IMMEDIATE')
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve gives the same invoices, row for row', async () => {
  const state = replay(log())
  assert.deepEqual([...state.keys()].sort(), ids)
  assert.deepEqual(
    ids.map((id) => [state.get(id)?.number, state.get(id)?.sent, state.get(id)?.voided, state.get(id)?.bill_address?.n ?? null]),
    [[1, '2041-02-04', null, 1], [2, null, '2041-02-05', 2], [3, null, null, null]],
  )
  assert.deepEqual(await folded(), ids.map((id) => state.get(id)))
})

test('evolve refuses a second void, as the trigger refuses it', async () => {
  assert.throws(() => replay([...log(), voids(9, 'T-2041-0002', '2041-02-06')]), /entry 9 voids T-2041-0002, which was voided on 2041-02-05/)
  await db.query('SAVEPOINT refused')
  await assert.rejects(fold([voids(9, 'T-2041-0002', '2041-02-06')]), /T-2041-0002 was voided on 2041-02-05/)
  await db.query('ROLLBACK TO SAVEPOINT refused')
})

test('evolve refuses an issue there, off its series\' numbering or whose figures do not make its total, and an event on an invoice not there', () => {
  assert.throws(() => replay([issue(1, 'T-2041-0001'), issue(2, 'T-2041-0001')]), /entry 2 issues T-2041-0001, which is already there/)
  assert.throws(() => replay([issue(1, 'T-2041-01')]), /entry 1 issues T-2041-01, which is no number of T-2041/)
  assert.throws(() => replay([issue(1, 'T-2041-0004', null, 2000_00)]), /entry 1 issues T-2041-0004 for 200000 minor units of EUR, but its figures come to 246000/)
  assert.throws(() => evolve(null, { type: 'sent', n: 9, invoice: 'T-2041-0009', day: '2041-02-03' }), /entry 9 has T-2041-0009 sent, which no issue made/)
})

test('replay starts from the invoices the founding carried, their seller as its text, and an erasure of an invoice\'s books data takes its commitments, as the folds do', async () => {
  const circle = (await db.query<{ c: string }>('SELECT circle.assembly() AS c')).rows[0].c
  const row = {
    circle, id: 'T-2040-0007', series: 'T-2040', number: 7, issued: '2040-12-01', due: '2040-12-31', bill_to: hex('d'), bill_address: null,
    seller: JSON.stringify(seller), label: 'Banners', currency: 'EUR', net: '10000', vat: '2000', total: '12000', sent: '2040-12-02', voided: null, reason: null, body: null,
  }
  const founding = entry(1, 'membership-motion:scope:found', { carried: { tables: [{ table: 'invoice.invoice', rows: [row] }] } })
  const erasure = entry(3, 'membership:member:erase', { $erasure: { subject: 'T-2040-0007', erased: ['books'] } })
  const state = replay([founding, voids(2, 'T-2040-0007', '2041-01-05'), erasure])
  const { circle: _, body: __, ...held } = row
  assert.deepEqual(state.get('T-2040-0007'), {
    ...held, seller, net: 100_00, vat: 20_00, total: 120_00, bill_to: { commitment: null, n: 1 }, voided: '2041-01-05', reason: { commitment: null, n: 2 },
  })
  // The same log folded as `cella.fold_log` does: the founding's carried
  // rows, the void by invoice's own fold, then each entry's erasures.
  await db.query('SAVEPOINT carried')
  // A scope whose log begins with this founding: none of the fixture's
  // commitments, its invoices carried away by the founding below.
  await db.query(`DELETE FROM cella.commitment WHERE field LIKE 'invoice.invoice.%'`)
  // Its series, which the founding carries beside it and evolve does not hold.
  await db.query(`INSERT INTO invoice.series (name, next) VALUES ('T-2040', 8)`)
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...(founding.payload.carried as object), sequences: {} }])
  await fold([voids(2, 'T-2040-0007', '2041-01-05')])
  for (const e of [founding, voids(2, 'T-2040-0007', '2041-01-05'), erasure]) {
    await db.query('SELECT cella.fold_erasures($1, $2)', [e.n, e.payload])
  }
  // Held as `cella test e2e` holds a scope, by `against`.
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
  assert.throws(() => replay([entry(1, 'membership-motion:scope:found', { carried: { tables: [{ table: 'invoice.invoice', rows: [{ ...row, net: '100.00' }] }] } })]),
    /entry 1 carries T-2040-0007 with an amount of "100.00", not in minor units/)
})
