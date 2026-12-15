// Replay equality on a fixture log (architecture.md, "Replay equality"),
// on a database holding the app's core, the membership and motion feats
// and this graft, in a transaction rolled back after: the log folded by
// membership-motion's SQL folds and replayed by its evolve keeps the same
// rows of what each change a motion carried replaced, row for row: a
// circle's amendment, a feature enabled and a role's amendment, a second
// amendment of the motion's to the same circle keeping none, a change
// naming no motion and another slice's entry keeping none; replay starts
// from the rows the founding carried. Run by `cella test slice
// membership-motion`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const sofia = 'sofia@evolved.example'

const entry = (n: number, op: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: sofia, date: `2041-04-${String(n).padStart(2, '0')}`, payload, v: versions })

// The fixture log: a motion's amendment of a circle, a feature it
// enables and a role it amends, then its second amendment of the same
// circle; an amendment no motion carried; and another slice's entry.
const log: Entry[] = [
  entry(1, 'circle:circle:amend', { circle: 'ag', name: 'Assembly', was: { name: 'General assembly' }, motion: 'm-9301' }),
  entry(2, 'circle:circle:enable', { circle: 'ag', feature: 'task', enabled: true, was: false, motion: 'm-9301' }),
  entry(3, 'circle:role:amend', { role: 'finance', duty: 'Keeps the books', was: { duty: null }, motion: 'm-9301' }),
  entry(4, 'circle:circle:amend', { circle: 'ag', name: 'The assembly', was: { name: 'Assembly' }, motion: 'm-9301' }),
  entry(5, 'circle:circle:amend', { circle: 'ag', name: 'Assembly', was: { name: 'The assembly' } }),
  entry(6, 'contact:contact:update', { contact: 'evolved-mill', fields: ['tags'], values: { tags: [] } }),
]

// Folds each of membership-motion's entries by its own fold, as
// `cella.fold_log` does once core's circles have folded the change.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    if (e.op.startsWith('circle:')) {
      await db.query('SELECT membership_motion.fold_replaced($1)', [{ ...e, cause: null }])
    }
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'Assembly', true) ON CONFLICT DO NOTHING`)
  await db.query(
    `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline) VALUES
       ('m-9301', 'ag', $1, 'Rename the assembly', 'consent', 'consent', '2041-03-20', '2041-03-31')`,
    [sofia],
  )
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve keeps the same rows, row for row', async () => {
  await db.query('SAVEPOINT logged')
  await fold(log)
  const state = replay(log)
  assert.deepEqual([...state.values()], [
    { motion: 'm-9301', op: 'circle:circle:amend', subject: 'ag', what: '', was: { name: 'General assembly' } },
    { motion: 'm-9301', op: 'circle:circle:enable', subject: 'ag', what: 'task', was: false },
    { motion: 'm-9301', op: 'circle:role:amend', subject: 'finance', what: '', was: { duty: null } },
  ])
  assert.deepEqual(await against(db, state, ['m-9301']), [])
  await db.query('ROLLBACK TO SAVEPOINT logged')
})

test('replay equality names a row folded that evolve does not hold', async () => {
  await db.query('SAVEPOINT differs')
  await fold(log)
  const state = replay(log.slice(0, 2))
  assert.deepEqual(await against(db, state, ['m-9301']), ['replaced m-9301 circle:role:amend finance : folded, and evolved from no entry'])
  await db.query('ROLLBACK TO SAVEPOINT differs')
})

test('replay starts from the rows the founding carried', async () => {
  const { circle } = (await db.query<{ circle: string }>('SELECT circle.assembly() AS circle')).rows[0]
  const carried = { tables: [{ table: 'membership_motion.replaced', rows: [{ motion: 'm-9301', circle, op: 'circle:circle:show', subject: 'ag', what: 'money', was: true }] }] }
  const founding = entry(1, 'membership-motion:scope:found', { carried })
  const logged = [founding, { ...log[0], n: 2 }]
  const state = replay(logged)
  assert.equal(state.size, 2)
  await db.query('SAVEPOINT carried')
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  await fold(logged.slice(1))
  assert.deepEqual(await against(db, state, ['m-9301']), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
