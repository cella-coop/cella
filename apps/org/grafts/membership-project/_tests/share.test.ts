// The budget shares alone, on a database holding the app's core, the
// member and project feats and this graft: a share goes to an active
// member from a live project's budget and never beyond what is left of
// it, and `membership_project.covers` refuses a budget below its shares, or
// in another currency than theirs. Run
// by `cella test slice membership-project`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const hugo = 'hugo@lanterne.example'

const share = (project: string, member: string, cents: number) =>
  db.query(`INSERT INTO membership_project.share (project, member, amount, granted) VALUES ($1, $2, cella.amount($3), '2026-10-24')`, [
    project,
    member,
    cents,
  ])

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

before(async () => {
  await db.connect()
  await db.query(`WITH person AS (INSERT INTO person.person (address, name) VALUES ($1, 'Hugo Lefèvre') ON CONFLICT DO NOTHING) INSERT INTO membership.member (address, status, since, shares) VALUES ($1, 'active', '2021-03-01', 40)`, [hugo])
  await db.query(`WITH person AS (INSERT INTO person.person (address, name) VALUES ('ines@lanterne.example', 'Inès Haddad') ON CONFLICT DO NOTHING) INSERT INTO membership.member (address, status, shares) VALUES ('ines@lanterne.example', 'invited', 0)`)
  await db.query(
    `INSERT INTO project.project (id, title, started, budget) VALUES
       ('ferrand-packaging', 'Maison Ferrand, packaging', '2026-09-01', cella.amount(1400000)),
       ('unbudgeted', 'No budget yet', '2026-10-01', NULL)`,
  )
})

after(async () => {
  await db.end()
})

test('shares add up within the budget, and the pot says what is left', async () => {
  await share('ferrand-packaging', hugo, 200000)
  await share('ferrand-packaging', hugo, 1000000)
  const { rows } = await db.query(`SELECT budget, shared, remaining FROM membership_project.pot WHERE project = 'ferrand-packaging'`)
  assert.deepEqual(rows[0], { budget: '1400000', shared: '1200000', remaining: '200000' })
})

test('a share beyond what is left of the budget is refused', async () => {
  await refused(() => share('ferrand-packaging', hugo, 200001), /a share of 200001 cents exceeds what is left of ferrand-packaging's budget, 200000 of 1400000 cents/)
})

test('a share goes to an active member, from a project with a budget', async () => {
  await refused(() => share('ferrand-packaging', 'ines@lanterne.example', 100), /a project member named is no active member/)
  await refused(() => share('unbudgeted', hugo, 100), /unbudgeted has no budget to share/)
  await refused(() => share('nowhere', hugo, 100), /no project nowhere/)
})

test('membership_project.covers refuses a budget below its shares', async () => {
  const covers = async () => (await db.query<{ r: string | null }>('SELECT membership_project.covers($1) AS r', [{ project: 'ferrand-packaging' }])).rows[0].r
  assert.equal(await covers(), null)
  await db.query('BEGIN')
  await db.query(`UPDATE project.project SET budget = cella.amount(1000000) WHERE id = 'ferrand-packaging'`)
  assert.match((await covers()) ?? '', /ferrand-packaging's shares come to 1200000 cents, more than a budget of 1000000/)
  await db.query('ROLLBACK')
})

test('a share is in its budget\'s currency, and a budget set in another is refused, never compared across them', async () => {
  await refused(
    () => db.query(`INSERT INTO membership_project.share (project, member, currency, amount, granted) VALUES ('ferrand-packaging', $1, 'ISK', cella.amount(100), '2026-10-24')`, [hugo]),
    /^a share in ISK is not in ferrand-packaging's budget's currency, EUR, and foreign exchange is not yet supported: grant it in EUR$/,
  )
  const covers = async () => (await db.query<{ r: string | null }>('SELECT membership_project.covers($1) AS r', [{ project: 'ferrand-packaging' }])).rows[0].r
  await db.query('BEGIN')
  await db.query(`UPDATE project.project SET currency = 'ISK', budget = cella.amount(900000000) WHERE id = 'ferrand-packaging'`)
  assert.equal(await covers(), 'ferrand-packaging\'s shares are in EUR, not its budget\'s currency, ISK, and foreign exchange is not yet supported: set its budget in EUR')
  await db.query('ROLLBACK')
})

test('the pot reads as its reader: one who reads no project reads none of its pot', async () => {
  const sql = `SELECT project FROM membership_project.pot WHERE project = 'ferrand-packaging'`
  assert.notDeepEqual((await db.query(sql)).rows, [])
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', 'nobody@lanterne.example', true)`)
    assert.deepEqual((await db.query(sql)).rows, [])
  } finally {
    await db.query('ROLLBACK')
  }
})
