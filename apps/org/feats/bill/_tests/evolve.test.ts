// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding the app's core and this feat, in a transaction
// rolled back after: the log folded by bill's SQL folds and replayed by
// its evolve gives the same bills, row for row; evolve moves a bill by
// its lifecycle's step, refusing a move from a status not its as the
// trigger refuses it, and refuses a record whose figures do not make its
// total and an event on a bill not there; replay starts from the bills
// the founding carried, refusing one carried in an earlier shape; and
// replay runs each event through its upcasters from the version its entry
// was written at, refusing an entry that holds none. Run by `cella test
// slice bill`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { base } from '@cella/org-db'
import { evolve, replay as replayed, versions, type Entry, type Evolved } from '../shared/models/index.ts'

const db = new pg.Client()
const replay = (entries: Entry[]) => replayed(entries, base)
const sofia = 'sofia@evolved.example'
const hugo = 'hugo@evolved.example'
const ids = ['bi-9900', 'bi-9901', 'bi-9902']
let circle = ''

const entry = (n: number, op: string, payload: Record<string, unknown>, actor = sofia, date = '2041-02-01'): Entry => ({ n, op, actor, date, payload, v: versions })
const record = (n: number, bill: string, reference: string, merged = false, total = 180_00) =>
  entry(n, 'bill:bill:record', {
    bill, circle, supplier: 'Imprimerie du Parc', reference, issued: '2041-01-28', due: '2041-02-27', label: 'Paper stock', category: '606',
    net: 150_00, vat: 30_00, total, merged,
    priced: [{ n: 1, description: 'Paper, 50 reams', quantity: '1', unit_price: 150_00, amount: 150_00, vat_rate: '20' }],
  })
const act = (n: number, verb: string, bill: string, actor: string, date: string) =>
  entry(n, `bill:bill:${verb}`, { bill, circle, amount: 180_00, day: date }, actor, date)

// The fixture log: three bills recorded, one merging into the first;
// the first approved and paid, the second approved, the third left
// recorded.
const log = (): Entry[] => [
  record(1, 'bi-9900', 'F-9900'),
  record(2, 'bi-9901', 'F-9901'),
  record(3, 'bi-9902', 'F-9902'),
  record(4, 'bi-9900', 'F-9900', true),
  act(5, 'approve', 'bi-9900', hugo, '2041-02-03'),
  act(6, 'pay', 'bi-9900', hugo, '2041-02-05'),
  act(7, 'approve', 'bi-9901', hugo, '2041-02-04'),
]

// Folds each entry by bill's own fold, as `cella.fold_log` does.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    await db.query(`SELECT bill.fold_${e.op.split(':')[2]}($1)`, [{ ...e, cause: null }])
  }
}

// The bills as `bill.bill` holds them, as evolve makes them.
async function folded(): Promise<Evolved[]> {
  const { rows } = await db.query<Evolved>(
    `SELECT circle, id, supplier, reference, issued::text, due::text, label, category, currency,
            cella.minor(net)::int AS net, cella.minor(vat)::int AS vat, cella.minor(total)::int AS total, status,
            recorded::text, recorder, approved::text, approver, paid::text
     FROM bill.bill WHERE id = ANY($1) ORDER BY id`,
    [ids],
  )
  return rows
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  circle = (await db.query<{ c: string }>('SELECT circle.assembly() AS c')).rows[0].c
  await fold(log())
  // Each bill adds up to its lines, as its deferred trigger holds at commit.
  await db.query('SET CONSTRAINTS ALL IMMEDIATE')
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve gives the same bills, row for row', async () => {
  const state = replay(log())
  assert.deepEqual([...state.keys()].sort(), ids)
  assert.deepEqual(
    ids.map((id) => [state.get(id)?.status, state.get(id)?.approved, state.get(id)?.approver, state.get(id)?.paid]),
    [['paid', '2041-02-03', hugo, '2041-02-05'], ['approved', '2041-02-04', hugo, null], ['recorded', null, null, null]],
  )
  assert.deepEqual(await folded(), ids.map((id) => state.get(id)))
})

test('evolve moves a bill by its lifecycle\'s step, refusing a move from a status not its, as the trigger refuses it', async () => {
  assert.throws(() => replay([...log(), act(8, 'pay', 'bi-9902', hugo, '2041-02-06')]), /bill:bill:pay: the bill is recorded, not approved/)
  assert.throws(() => replay([...log(), act(8, 'approve', 'bi-9900', hugo, '2041-02-06')]), /bill:bill:approve: the bill is paid, not recorded/)
  await db.query('SAVEPOINT refused')
  await assert.rejects(fold([act(8, 'pay', 'bi-9902', hugo, '2041-02-06')]), /bi-9902 is recorded, and cannot become paid/)
  await db.query('ROLLBACK TO SAVEPOINT refused')
})

test('evolve refuses a record whose figures do not make its total, one already there, and an event on a bill not there', () => {
  assert.throws(() => replay([record(1, 'bi-9903', 'F-9903', false, 200_00)]), /entry 1 records bi-9903 for 20000 minor units of EUR, but its figures come to 18000/)
  assert.throws(() => replay([record(1, 'bi-9903', 'F-9903'), record(2, 'bi-9903', 'F-9904')]), /entry 2 records bi-9903, which is already there/)
  assert.throws(() => evolve(null, { type: 'paid', n: 9, bill: 'bi-9904', day: '2041-02-03' }), /entry 9 has bi-9904 paid, which no record made/)
})

test('replay starts from the bills the founding carried, its amounts in minor units, and refuses one carried in an earlier shape', () => {
  const row = {
    circle, id: 'bi-9905', supplier: 'Imprimerie du Parc', reference: 'F-9905', issued: '2041-01-20', due: '2041-02-19', label: 'Toner',
    category: '606', currency: 'EUR', net: '10000', vat: '2000', total: '12000', status: 'recorded', recorded: '2041-01-21',
    recorder: sofia, approved: null, approver: null, paid: null, body: null,
  }
  const founding = (r: Record<string, unknown>) => entry(1, 'membership-motion:scope:found', { carried: { tables: [{ table: 'bill.bill', rows: [r] }] } })
  const state = replay([founding(row), act(2, 'approve', 'bi-9905', hugo, '2041-02-02')])
  const { body: _, ...held } = row
  assert.deepEqual(state.get('bi-9905'), { ...held, net: 100_00, vat: 20_00, total: 120_00, status: 'approved', approved: '2041-02-02', approver: hugo })
  assert.throws(() => replay([founding({ ...row, net: '100.00' })]), /entry 1 carries bi-9905 with an amount of "100.00", not in minor units/)
})

test('replay runs each event through its upcasters from the version its entry was written at, and refuses an entry that holds none', () => {
  // A chain where recorded has gone to v2, its one step from v1 writing
  // the label in capitals: an entry written at v1 runs it, one at v2 does not.
  const chain = { versions: { ...versions, recorded: 2 }, upcasters: { recorded: [(e: Readonly<Record<string, unknown>>) => ({ ...e, label: String(e.label).toUpperCase() })] } }
  const at = (v: number) => ({ ...record(1, 'bi-9906', 'F-9906'), v: { recorded: v } })
  assert.equal(replayed([at(1)], base, chain).get('bi-9906')?.label, 'PAPER STOCK')
  assert.equal(replayed([at(2)], base, chain).get('bi-9906')?.label, 'Paper stock')
  assert.equal(replay([at(1)]).get('bi-9906')?.label, 'Paper stock', 'bill\'s own chain: every event at v1')
  assert.throws(() => replay([at(2)]), /recorded was written at version 2, but its latest is 1/)
  assert.throws(() => replay([{ ...record(1, 'bi-9906', 'F-9906'), v: {} }]), /entry 1, bill:bill:record, holds no version of recorded/)
})
