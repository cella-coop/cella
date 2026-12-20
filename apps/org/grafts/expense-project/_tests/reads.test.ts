// What expense-project's reads show of a filing to each reader, on a
// database holding the app's core, the expense and project feats and
// this graft. A filing shows to a reader of either end, the other as
// Restricted: Desk's expense is filed under Yard's project. Read as a
// reader of Desk alone, the expense's project, on its page and in the
// Project column, is Restricted, never the coop's own; read as a reader
// of Yard alone, the project's expenses show the expense as a Restricted
// row, its amount never, its totals the port's, which this test stubs
// as releasing nothing; read as a reader of both, each whole. Each read is
// limited to the record whose page or row it is: a reader of Yard alone
// reads no project of an expense they do not read, a reader of Desk alone
// no expense of a project they do not read. Its fixtures are made in each
// read's own transaction and rolled back. Run by `cella test slice
// expense-project`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Analytics } from '@cella/org-analytics'
import { filed, projects, spent } from '../server/drivers/pg/rebill.ts'

const db = new pg.Client()
const member = 'reads-member@test.example'
const desk = 'desk-reader@test.example'
const yard = 'yard-reader@test.example'
const both = 'both-reader@test.example'
const live = [{ id: 'reads-yard', title: 'Yard fit-out' }]
// The port, releasing no cell: the totals it releases are the e2e's
// (`analytics-shell`), and these reads are the filings'.
const none: Analytics = {
  catalog: async () => ({}),
  run: async () => ({ head: { n: 0, hash: null }, columns: [], rows: [], more: false, withheld: 0 }),
}

// Desk's expense filed under Yard's project, and a reader of each circle
// and of both.
async function fixtures() {
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('reads-desk', 'Desk'), ('reads-yard', 'Yard')`)
  await db.query(
    `INSERT INTO person.person (address, name) VALUES ($1, 'Member'), ($2, 'Desk reader'), ($3, 'Yard reader'), ($4, 'Both reader')`,
    [member, desk, yard, both],
  )
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('reads-desk-eye', 'reads-desk', 'Desk eye'), ('reads-yard-eye', 'reads-yard', 'Yard eye')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('reads-desk-eye', circle.assembly(), 'read', 'm-2026-801/1', '2026-01-01', 'reads-desk'),
       ('reads-yard-eye', circle.assembly(), 'read', 'm-2026-801/2', '2026-01-01', 'reads-yard')`,
  )
  await db.query(
    `INSERT INTO circle.tenure (circle, holder, role) VALUES
       ('reads-desk', $1, 'reads-desk-eye'), ('reads-yard', $2, 'reads-yard-eye'),
       ('reads-desk', $3, 'reads-desk-eye'), ('reads-yard', $3, 'reads-yard-eye')`,
    [desk, yard, both],
  )
  await db.query(
    `INSERT INTO expense.expense (circle, id, member, day, label, category, net) VALUES ('reads-desk', 'ex-8001', $1, '2026-10-19', 'Courier', '624', cella.amount(4000))`,
    [member],
  )
  await db.query(`INSERT INTO project.project (circle, id, title, started) VALUES ('reads-yard', 'reads-yard', 'Yard fit-out', '2026-09-01')`)
  await db.query(`INSERT INTO expense_project.rebill (expense, project) VALUES ('ex-8001', 'reads-yard')`)
}

// What `read` gives `actor` on the app's role, over the fixtures, in a
// transaction rolled back.
async function reading<T>(actor: string, read: () => Promise<T>): Promise<T> {
  await db.query('BEGIN')
  try {
    await fixtures()
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
    return await read()
  } finally {
    await db.query('ROLLBACK')
  }
}

const project = (actor: string) => reading(actor, async () => (await filed(db, ['ex-8001']))[0])
const column = (actor: string) => reading(actor, async () => (await db.query(`SELECT id, project FROM (${projects}) x WHERE id = 'ex-8001'`)).rows)
const spending = (actor: string) => reading(actor, async () => (await spent(none, db, ['reads-yard']))[0])
// Whether `actor` reads each end: the expense, and the project.
const ends = (actor: string) =>
  reading(actor, async () => ({
    expense: (await db.query(`SELECT 1 FROM expense.claims WHERE id = 'ex-8001'`)).rowCount === 1,
    project: (await db.query(`SELECT 1 FROM project.portfolio WHERE id = 'reads-yard'`)).rowCount === 1,
  }))

let base = ''

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-10-24'`)
  base = (await db.query<{ base: string }>('SELECT cella.base() AS base')).rows[0].base
})

after(async () => {
  await db.end()
})

test('a reader of the expense alone reads its project as Restricted, never the coop', async () => {
  assert.deepEqual(await ends(desk), { expense: true, project: false })
  assert.deepEqual(await project(desk), { project: null, title: null, restricted: true, projects: [] }, 'filed, under a project Restricted to them: no id, no title')
  assert.deepEqual(await column(desk), [{ id: 'ex-8001', project: 'Restricted' }], 'the Project column names it Restricted, not the coop')
  assert.deepEqual((await spending(desk)).expenses, [], 'a project they do not read lists them no expense')
})

test('a reader of the project alone reads its expense as a Restricted row, its amount never', async () => {
  assert.deepEqual(await ends(yard), { expense: false, project: true })
  assert.deepEqual(await project(yard), { project: null, title: null, restricted: false, projects: live }, 'an expense they do not read shows them no project')
  assert.deepEqual(await column(yard), [], 'nor shows them its row')
  const read = await spending(yard)
  assert.deepEqual(read.expenses, [{ id: null, label: null, day: null, currency: null, total: null, status: null }], "the project's expense is Restricted: no id, label, day, currency, amount or status")
  assert.equal(read.withheld, true, "its totals are the port's, withheld where it releases none")
})

test('a reader of both ends reads the filing whole', async () => {
  assert.deepEqual(await ends(both), { expense: true, project: true })
  assert.deepEqual(await project(both), { project: 'reads-yard', title: 'Yard fit-out', restricted: false, projects: live })
  assert.deepEqual(await column(both), [{ id: 'ex-8001', project: 'Yard fit-out' }])
  assert.deepEqual((await spending(both)).expenses, [{ id: 'ex-8001', label: 'Courier', day: '2026-10-19', currency: base, total: 4000, status: 'draft' }])
})
