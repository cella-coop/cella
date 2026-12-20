// membership-project's fold (`server/drivers/pg/005-folds.sql`), on a database holding
// the app's core, the member and project feats and this graft, in a
// transaction rolled back after: a share granted under the id, the
// amount and the day its entry names, and one beyond what is left of the
// budget refused as its handler's was; a placing's tenures, seated and
// ended by the seat ids its entry names, on its day, by core's
// `circle.fold_tenures`; and the op before its rename folding by the same
// fold.
// Run by `cella test slice membership-project`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const sacha = 'sacha@folded.example'

const fold = (n: number, payload: unknown) =>
  db.query(`SELECT membership_project.fold_share($1)`, [{ n, op: 'membership-project:project:share', actor: sacha, date: '2041-02-03', cause: null, payload }])

const foldPlace = (n: number, payload: unknown) =>
  db.query(`SELECT membership_project.fold_place($1)`, [{ n, op: 'membership-project:project:place', actor: sacha, date: '2041-02-03', cause: null, payload }])

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await db.query(`SELECT set_config('cella.clock', '2041-02-03', true)`)
  await db.query(`WITH person AS (INSERT INTO person.person (address, name) VALUES ($1, 'Sacha Folded')) INSERT INTO membership.member (address, status, since, shares) VALUES ($1, 'active', '2040-03-01', 1)`, [sacha])
  await db.query(`INSERT INTO project.project (id, title, started, budget) VALUES ('folded-site', 'Folded, site', '2041-01-02', cella.amount(100000))`)
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a share folds under the id, the amount and the day its entry names, and one beyond the budget is refused', async () => {
  await fold(1, { project: 'folded-site', member: sacha, amount: 60000, circle: 'assembly', share: 9001, granted: '2041-02-03' })
  assert.deepEqual((await db.query(`SELECT id, project, member, cella.minor(amount) AS cents, to_char(granted, 'YYYY-MM-DD') AS granted FROM membership_project.share WHERE project = 'folded-site'`)).rows, [
    { id: '9001', project: 'folded-site', member: sacha, cents: '60000', granted: '2041-02-03' },
  ])
  await db.query('SAVEPOINT refused')
  await assert.rejects(fold(2, { project: 'folded-site', member: sacha, amount: 60000, circle: 'assembly', share: 9002, granted: '2041-02-03' }), /exceeds what is left of folded-site's budget, 40000 of 100000 cents/)
  await db.query('ROLLBACK TO SAVEPOINT refused')
})

test('a placing folds its tenures, seated and ended by the seat ids its entry names, on its day', async () => {
  await db.query('SAVEPOINT place')
  const { circle } = (await db.query<{ circle: string }>('SELECT circle.assembly() AS circle')).rows[0]
  const held = 'projects/folded-site'
  const tenures = async () =>
    (await db.query(`SELECT id::text AS id, holder, role, circle, to_char(since, 'YYYY-MM-DD') AS since, to_char(until, 'YYYY-MM-DD') AS until FROM circle.tenure WHERE held = $1 ORDER BY id`, [held])).rows
  await foldPlace(3, {
    project: 'folded-site', lead: sacha, members: [sacha], circle,
    tenures: { ended: [], seated: [{ seat: 9101, circle, member: sacha, role: 'project-lead', held }, { seat: 9102, circle, member: sacha, role: 'project-member', held }] },
  })
  assert.deepEqual(await tenures(), [
    { id: '9101', holder: sacha, role: 'project-lead', circle, since: '2041-02-03', until: null },
    { id: '9102', holder: sacha, role: 'project-member', circle, since: '2041-02-03', until: null },
  ])
  await foldPlace(4, { project: 'folded-site', lead: null, members: [], circle, tenures: { ended: [9101, 9102], seated: [] } })
  assert.deepEqual((await tenures()).map((t) => t.until), ['2041-02-03', '2041-02-03'])
  await db.query('ROLLBACK TO SAVEPOINT place')
})


test('the op before its rename, membership-project:project:crew, folds as place does, and no power lets it be written', async () => {
  const fold = async (op: string) => (await db.query(`SELECT fn::text AS fn FROM cella.fold WHERE op = $1 AND owner = 'membership-project'`, [op])).rows
  assert.deepEqual(await fold('membership-project:project:crew'), await fold('membership-project:project:place'))
  assert.deepEqual((await db.query(`SELECT op FROM cella.power WHERE op = 'membership-project:project:crew'`)).rows, [])
})
