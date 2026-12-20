// A charge shows to a reader of either end, the other as Restricted, on
// a database holding the app's core, the invoice and project feats and
// this graft: Yard's project is billed by Desk's invoice and by Yard's
// own. The project an invoice bills and the Project column, read as a
// reader of Desk alone, show Yard's project as Restricted; a project's
// invoices, read as a reader of Yard alone, show Desk's invoice as a
// Restricted row after Yard's, none of what its nets sum where the port
// cannot answer, and the port's whole where it does; a reader of both
// reads each whole. The slice's other tests share the database, so
// this one keeps to circles, people, a series, invoices and a project of
// its own. Run by `cella test slice invoice-project`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Analytics, Value } from '@cella/org-analytics'
import { charged, invoiced, projectOf } from '../server/drivers/pg/charge.ts'

const db = new pg.Client()
const desk = 'desk-reader@test.example'
const yard = 'yard-reader@test.example'
const both = 'both-reader@test.example'
let base = ''

// What `read` gives `actor` on the app's role, in a transaction rolled
// back.
async function reading<T>(actor: string, read: () => Promise<T>): Promise<T> {
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
    return await read()
  } finally {
    await db.query('ROLLBACK')
  }
}

const project = (actor: string) => reading(actor, async () => (await charged(db, ['R-2027-0002']))[0].project)
const column = (actor: string) =>
  reading(actor, async () => (await db.query(`SELECT id, project FROM (${projectOf}) x WHERE id LIKE 'R-2027-%' ORDER BY id`)).rows)
// The port, as a server with no analytics shell has it: what a project
// invoiced is then the sum of the invoices its reader reads. What the
// port releases is the e2e's (`analytics-shell`); `answering` releases
// what it is handed.
const none: Analytics = {
  catalog: async () => ({}),
  run: async () => {
    throw new Error('no analytics shell')
  },
}
const answering = (rows: Record<string, Value>[]): Analytics => ({
  catalog: async () => ({}),
  run: async () => ({ head: { n: 0, hash: null }, columns: [], rows, more: false, withheld: 0 }),
})
const invoices = (actor: string, port: Analytics = none) => reading(actor, async () => (await invoiced(port, db, ['reads-yard']))[0])

// An invoice of one line, its net its line's, made in one transaction
// since its lines balancing it is checked at commit.
async function invoice(circle: string, n: number, label: string, net: number) {
  const id = `R-2027-000${n}`
  await db.query('BEGIN')
  await db.query(
    `INSERT INTO invoice.invoice (circle, id, series, number, issued, due, bill_to, label, net, total)
     VALUES ($1, $2, 'R-2027', $3, $4, '2027-02-28', 'Yard Shop', $5, cella.amount($6), cella.amount($6))`,
    [circle, id, n, `2027-01-0${n}`, label, net],
  )
  await db.query(
    `INSERT INTO invoice.line (invoice, n, description, quantity, unit_price, amount, vat_rate)
     VALUES ($1, 1, $2, 1, cella.amount($3), cella.amount($3), 0)`,
    [id, label, net],
  )
  await db.query('COMMIT')
}

before(async () => {
  await db.connect()
  base = (await db.query<{ base: string }>('SELECT cella.base()::text AS base')).rows[0].base
  // Yard's project billed by Desk's invoice and by Yard's, and a reader
  // of each circle and of both.
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('reads-desk', 'Desk'), ('reads-yard', 'Yard')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Desk reader'), ($2, 'Yard reader'), ($3, 'Both reader')`, [desk, yard, both])
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('reads-desk-eye', 'reads-desk', 'Desk eye'), ('reads-yard-eye', 'reads-yard', 'Yard eye')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('reads-desk-eye', circle.assembly(), 'read', 'm-2026-301/1', '2026-01-01', 'reads-desk'),
       ('reads-yard-eye', circle.assembly(), 'read', 'm-2026-301/2', '2026-01-01', 'reads-yard')`,
  )
  await db.query(
    `INSERT INTO circle.tenure (circle, holder, role) VALUES
       ('reads-desk', $1, 'reads-desk-eye'), ('reads-yard', $2, 'reads-yard-eye'),
       ('reads-desk', $3, 'reads-desk-eye'), ('reads-yard', $3, 'reads-yard-eye')`,
    [desk, yard, both],
  )
  await db.query(`INSERT INTO project.project (circle, id, title, started) VALUES ('reads-yard', 'reads-yard', 'Yard clearing', '2026-09-01')`)
  await db.query(`INSERT INTO invoice.series (name, next) VALUES ('R-2027', 3)`)
  await invoice('reads-yard', 1, 'Clearing', 50000)
  await invoice('reads-desk', 2, 'Survey', 30000)
  await db.query(`INSERT INTO invoice_project.charge (invoice, project) VALUES ('R-2027-0001', 'reads-yard'), ('R-2027-0002', 'reads-yard')`)
})

after(async () => {
  await db.end()
})

test('a reader of the invoice alone reads its project as Restricted, its id and title never', async () => {
  assert.deepEqual(await project(desk), { id: null, title: null }, 'the project it bills is Restricted, not none')
  assert.deepEqual(await column(desk), [{ id: 'R-2027-0002', project: 'Restricted' }], 'the Project column names it Restricted')
  assert.deepEqual(await invoices(desk), { invoices: [], nets: [] }, 'a project they do not read lists them no invoice')
})

test("a reader of the project alone reads another circle's invoice as a Restricted row, after those they read, none of what its nets sum", async () => {
  assert.equal(await project(yard), null, 'an invoice they do not read shows them the project of none')
  assert.deepEqual(
    await invoices(yard),
    {
      invoices: [
        { id: 'R-2027-0001', label: 'Clearing', issued: '2027-01-01', currency: base, net: 50000, voided: null },
        { id: null, label: null, issued: null, currency: null, net: null, voided: null },
      ],
      nets: [{ currency: base, amount: 50000 }],
    },
    "Desk's invoice is Restricted: no id, label, day, currency or net, though it is the later",
  )
  const whole = await invoices(yard, answering([{ 'i.project': 'reads-yard', 'i.currency': base, 'i.net': 80000 }]))
  assert.deepEqual(whole.nets, [{ currency: base, amount: 80000 }], "what it invoiced is the port's, every invoice charged to it, whoever reads it")
  assert.equal(whole.invoices[1].id, null, 'the invoice they do not read stays Restricted')
})

test('a reader of both ends reads every charge whole', async () => {
  assert.deepEqual(await project(both), { id: 'reads-yard', title: 'Yard clearing' })
  assert.deepEqual(await column(both), [
    { id: 'R-2027-0001', project: 'Yard clearing' },
    { id: 'R-2027-0002', project: 'Yard clearing' },
  ])
  const read = await invoices(both)
  assert.deepEqual(
    read.invoices.map((i) => [i.id, i.net]),
    [
      ['R-2027-0002', 30000],
      ['R-2027-0001', 50000],
    ],
  )
  assert.deepEqual(read.nets, [{ currency: base, amount: 80000 }])
})
