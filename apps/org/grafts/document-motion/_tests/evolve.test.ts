// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding the app's core, the document and motion feats and
// this graft, in a transaction rolled back after: a log of proposals,
// their motions and actions written as the motion feat's fold writes
// them, folded by document-motion's fold and replayed by its evolve gives
// what `document_motion.adoption` reads, row for row, a proposal with no
// action to adopt keeping nothing and an action naming no version
// refused by both; replay starts from the actions the founding carried.
// Run by `cella test slice document-motion`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { createDoc, edits } from '@cella/org-body/models'
import { against } from '../server/drivers/pg/replay.ts'
import { replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()

const entry = (n: number, op: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: 'sofia@evolved.example', date: '2041-04-01', payload, v: versions })

const proposal = (n: number, motion: string, actions: { kind: string; args: Record<string, unknown> }[]) =>
  entry(n, 'motion:motion:propose', { motion, circle: 'ag', procedure: 'consent', ballot: 'open', deadline: '2041-04-15', actions })

// Folds each proposal: its motion and actions as the motion feat's fold
// writes them, then document-motion's own fold, as `cella.fold_log` runs
// them in tree order.
async function fold(entries: Entry[]) {
  for (const e of entries.filter((e) => e.op === 'motion:motion:propose')) {
    const p = e.payload as { motion: string; actions: { kind: string; args: object }[] }
    await db.query(
      `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline) VALUES ($1, 'ag', $2, 'Adopt', 'consent', 'consent', $3, '2041-04-15')`,
      [p.motion, e.actor, e.date],
    )
    for (const [i, a] of p.actions.entries()) {
      await db.query('INSERT INTO motion.action (motion, n, kind, args) VALUES ($1, $2, $3, $4)', [p.motion, i + 1, a.kind, a.args])
    }
    await db.query('SELECT document_motion.fold_propose($1)', [{ ...e, cause: null }])
  }
}

const doc = createDoc()
edits.paste(doc, undefined, 0, [{ type: 'paragraph', runs: [{ text: 'Every page is reviewed before it ships.' }], children: [] }])
doc.commit()

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await db.query(`INSERT INTO document.document (id, title) VALUES ('evolved-rules', 'Evolved rules'), ('evolved-card', 'Evolved card')`)
  for (const d of ['evolved-rules', 'evolved-card']) {
    await db.query(`INSERT INTO document.version (document, n, saved, snapshot, frontier, vv) VALUES ($1, 1, '2041-03-01', $2, $3, $4)`, [
      d,
      Buffer.from(doc.export({ mode: 'snapshot' })),
      JSON.stringify(doc.frontiers()),
      JSON.stringify(Object.fromEntries(doc.version().toJSON())),
    ])
  }
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the folds and replayed by evolve gives what adoption reads, row for row', async () => {
  const log = [
    proposal(1, 'mo-9301', [{ kind: 'end', args: { policy: 'evolved/1' } }, { kind: 'adopt', args: { version: 'evolved-rules@1' } }, { kind: 'adopt', args: { version: 'evolved-card@1' } }]),
    proposal(2, 'mo-9302', [{ kind: 'end', args: { policy: 'evolved/1' } }]),
    entry(3, 'contact:contact:update', { contact: 'evolved-mill', fields: ['tags'], values: { tags: [] } }),
  ]
  await db.query('SAVEPOINT logged')
  await fold(log)
  const state = replay(log)
  assert.deepEqual([...state.values()], [
    { motion: 'mo-9301', n: 2, version: 'evolved-rules@1' },
    { motion: 'mo-9301', n: 3, version: 'evolved-card@1' },
  ])
  assert.deepEqual(await against(db, state, ['mo-9301', 'mo-9302']), [])
  await db.query('ROLLBACK TO SAVEPOINT logged')
})

test('an action to adopt naming no version is refused by the fold and by evolve', async () => {
  const log = [proposal(1, 'mo-9303', [{ kind: 'adopt', args: {} }])]
  assert.throws(() => replay(log), /entry 1 proposes mo-9303, whose action 1 names no version to adopt/)
  await db.query('SAVEPOINT unnamed')
  await assert.rejects(fold(log), /no version is named to adopt/)
  await db.query('ROLLBACK TO SAVEPOINT unnamed')
})

test('replay starts from the actions the founding carried', async () => {
  const { circle } = (await db.query<{ circle: string }>('SELECT circle.assembly() AS circle')).rows[0]
  await db.query('SAVEPOINT carried')
  await db.query(`INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline) VALUES ('mo-9401', 'ag', 'sofia@evolved.example', 'Adopt', 'consent', 'consent', '2041-03-01', '2041-03-15')`)
  const carried = { tables: [{ table: 'motion.action', rows: [{ circle, motion: 'mo-9401', n: 1, kind: 'adopt', args: { version: 'evolved-rules@1' } }] }] }
  const founding = entry(1, 'membership-motion:scope:found', { carried })
  const logged = [founding, proposal(2, 'mo-9402', [{ kind: 'adopt', args: { version: 'evolved-card@1' } }])]
  const state = replay(logged)
  assert.deepEqual([...state.values()], [
    { motion: 'mo-9401', n: 1, version: 'evolved-rules@1' },
    { motion: 'mo-9402', n: 1, version: 'evolved-card@1' },
  ])
  await db.query('INSERT INTO motion.action (motion, n, kind, args) VALUES ($1, $2, $3, $4)', ['mo-9401', 1, 'adopt', { version: 'evolved-rules@1' }])
  await fold(logged.slice(1))
  assert.deepEqual(await against(db, state, ['mo-9401', 'mo-9402']), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
