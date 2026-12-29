// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding the app's core and this feat, unseeded, in a
// transaction rolled back after: the log folded by document's SQL folds
// and replayed by its evolve gives the same documents, updates, versions,
// comments and adoptions, row for row, each comment's text as the
// commitment the fold applies, a document another slice's entry starts
// among them; evolve refuses a document started twice, an update to a
// document not there, a version taken and a comment on a version not
// there, as the folds and keys refuse them; replay starts from the state
// the founding carried, a generated document's generation evolves from
// it, and an erasure of an author's profile data takes their comments'
// commitments, as the folds do. Run by `cella test slice document`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { createDoc, edits } from '@cella/org-body/models'
import { against } from '../server/drivers/pg/replay.ts'
import { evolve, replay, empty, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const camille = 'camille@evolved.example'
const ana = 'ana@evolved.example'
const hex = (b: Uint8Array) => Buffer.from(b).toString('hex')
const commit = (c: string) => ({ $commit: c.repeat(64) })

// A draft of one paragraph, then a second, as two Loro updates, and a
// snapshot after each.
const doc = createDoc()
edits.paste(doc, undefined, 0, [{ type: 'paragraph', runs: [{ text: 'The coop keeps its books open.' }], children: [] }])
doc.commit()
const opening = doc.export({ mode: 'update' })
const first = doc.export({ mode: 'snapshot' })
const firstAt = { frontier: doc.frontiers(), vv: Object.fromEntries(doc.version().toJSON()) }
const from = doc.version()
edits.paste(doc, undefined, 1, [{ type: 'paragraph', runs: [{ text: 'Every member reads them.' }], children: [] }])
doc.commit()
const edit = doc.export({ mode: 'update', from })
const second = doc.export({ mode: 'snapshot' })
const secondAt = { frontier: doc.frontiers(), vv: Object.fromEntries(doc.version().toJSON()) }

const one = async <R>(sql: string, values: unknown[] = []) => (await db.query(sql, values)).rows[0] as R
const digest = async (b: Uint8Array) => (await one<{ d: string }>(`SELECT encode(cella.digest($1::bytea), 'hex') AS d`, [Buffer.from(b)])).d
const hashed = async (b: Uint8Array) => (await one<{ h: string }>(`SELECT encode(cella.document_hash($1::bytea), 'hex') AS h`, [Buffer.from(b)])).h

const entry = (n: number, op: string, payload: Record<string, unknown>, actor = camille): Entry => ({ n, op, actor, date: `2041-03-${String(n).padStart(2, '0')}`, payload, v: versions })
const embeds = (document: string, to: string[]) => [{ from: `documents/${document}`, role: 'embeds', to }]

// The creation a meeting's minute entry carries, as document-meeting's
// fold reads it (`document.fold_creating`).
const minuted = (e: Entry) => (e.op === 'meeting:meeting:minute' ? ((e.payload.created as Record<string, unknown> | null) ?? null) : null)

// The fixture log: the rules started with their opening update, embedding
// a motion; an edit appending the second paragraph and embedding none;
// version 1 saved, commented on by its quote and as a whole, and
// adopted; a meeting's minutes started by its minute entry, with no
// update; another feat's entry, which changes no row.
let log: Entry[] = []

// Folds each of document's entries by its own fold, as `cella.fold_log`
// does, a minute's creation by `document.fold_creating`, then each
// entry's erasures.
async function fold(entries: Entry[]) {
  const by: Record<string, string> = {
    'document:document:create': 'fold_create',
    'document:document:edit': 'fold_edit',
    'document:document:version': 'fold_version',
    'document:document:comment': 'fold_comment',
    'document:document:adopt': 'fold_adopt',
    'document:document:generate': 'fold_generate',
  }
  for (const e of entries) {
    if (by[e.op]) {
      await db.query(`SELECT document.${by[e.op]}($1)`, [{ ...e, cause: null }])
    }
    const created = minuted(e)
    if (created) {
      await db.query('SELECT document.fold_creating($1, $2, $3, $4)', [e.n, e.actor, e.date, created])
    }
    await db.query('SELECT cella.fold_erasures($1, $2)', [e.n, e.payload])
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await db.query(`INSERT INTO circle.circle (id, name) SELECT 'ag', 'ag' WHERE NOT EXISTS (SELECT FROM circle.grantee g WHERE g.id = 'ag')`)
  const hash = await hashed(first)
  log = [
    entry(1, 'document:document:create', {
      document: 'evolved-rules', receipt: 1, digest: await digest(opening), title: 'Evolved rules', circle: 'ag', appended: 9101, update: hex(opening),
      refs: embeds('evolved-rules', ['motions/m-2041-001']),
    }),
    entry(2, 'document:document:edit', { document: 'evolved-rules', receipt: 2, digest: await digest(edit), appended: 9102, update: hex(edit), refs: embeds('evolved-rules', []) }),
    entry(3, 'document:document:version', { document: 'evolved-rules', version: 'evolved-rules@1', hash, n: 1, snapshot: hex(first), ...firstAt }),
    entry(4, 'document:document:comment', { comment: 9103, version: 'evolved-rules@1', quote: 'books open', anchor: { block: 'b', from: 'f', to: 't' }, text: commit('a') }),
    entry(5, 'document:document:comment', { comment: 9104, version: 'evolved-rules@1', quote: null, anchor: null, text: commit('b') }, ana),
    entry(6, 'document:document:adopt', {
      document: 'evolved-rules', version: 'evolved-rules@1', hash, adopted: '2041-03-06', receipt: 6, base: null, motion: 'm-2041-001', adoption: 9105,
    }),
    entry(7, 'meeting:meeting:minute', {
      meeting: 'evolved-ag', created: { document: 'evolved-minutes', receipt: null, digest: null, title: 'Evolved minutes', circle: 'ag', appended: null, update: null },
    }),
    entry(8, 'contact:contact:update', { contact: 'evolved-mill', fields: ['tags'], values: { tags: [] } }),
  ]
  await fold(log)
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve gives the same documents, row for row, each comment\'s text as the fold committed it', async () => {
  const state = replay(log, minuted)
  assert.deepEqual([...state.documents.keys()].sort(), ['evolved-minutes', 'evolved-rules'])
  assert.deepEqual(state.documents.get('evolved-rules')?.embeds, [])
  assert.deepEqual([...state.updates.keys()], [9101, 9102])
  assert.deepEqual(state.versions.get('evolved-rules@1')?.saved, '2041-03-03')
  assert.deepEqual(state.comments.get(9104)?.text, { commitment: 'b'.repeat(64), n: 5 })
  assert.deepEqual(state.adoptions.get(9105)?.base, null)
  assert.deepEqual(await against(db, state), [])
})

test('evolve refuses a document started twice, an update to one not there, a version taken and a comment on a version not there', () => {
  assert.throws(() => replay([...log, log[0]], minuted), /entry 1 starts evolved-rules, which is already there/)
  assert.throws(
    () => replay([...log, entry(9, 'document:document:edit', { document: 'evolved-nowhere', receipt: 9, appended: 9109, update: '00' })], minuted),
    /entry 9 appends an update to evolved-nowhere, which the documents do not hold/,
  )
  assert.throws(() => replay([...log, { ...log[2], n: 9 }], minuted), /entry 9 saves evolved-rules@1, which is already there/)
  assert.throws(
    () => evolve(empty(), { type: 'commented', n: 9, actor: ana, date: '2041-03-09', p: { comment: 1, version: 'evolved-nowhere@1', text: commit('c') } }),
    /entry 9 comments on evolved-nowhere@1, which the versions do not hold/,
  )
})

test('replay starts from the state the founding carried, evolves a generation of a generated document, and an erasure of an author\'s profile data takes their comments\' commitments, as the folds do', async () => {
  const hash = await hashed(second)
  const rows = {
    'document.document': [{ circle: 'ag', id: 'carried-statutes', title: 'Carried statutes', embeds: [] }],
    'document.update': [{ circle: 'ag', n: 9201, receipt: 1, document: 'carried-statutes', author: null, at: '2041-02-01', bytes: `\\x${hex(opening)}` }],
    'document.version': [{
      circle: 'ag', id: 'carried-statutes@1', document: 'carried-statutes', n: 1, saved: '2041-02-01', snapshot: `\\x${hex(first)}`,
      frontier: JSON.stringify(firstAt.frontier), vv: JSON.stringify(firstAt.vv),
    }],
    'document.comment': [{
      circle: 'ag', id: 9202, version: 'carried-statutes@1', author: camille, at: '2041-02-02', quote: null, anchor: null, text: commit('c'), resolved: false,
    }],
    'document.adoption': [{ circle: 'ag', n: 9203, receipt: 1, document: 'carried-statutes', version: 'carried-statutes@1', base: null, adopted: '2041-02-02' }],
    'document.generated': [{ document: 'carried-statutes', circle: 'ag', template: '[]' }],
    'document.generation': [{ circle: 'ag', document: 'carried-statutes', version: 'carried-statutes@1', motion: 'm-2041-000', day: '2041-02-01' }],
  }
  const carried = { tables: Object.entries(rows).map(([table, r]) => ({ table, rows: r })) }
  const founding = entry(1, 'membership-motion:scope:found', { carried })
  const logged = [
    founding,
    entry(2, 'document:document:generate', {
      document: 'carried-statutes', version: 'carried-statutes@2', hash, base: 'carried-statutes@1', adopted: '2041-03-02', receipt: 2, policies: [],
      motion: 'm-2041-002', day: '2041-03-01', appended: 9204, update: hex(edit), n: 2, snapshot: hex(second), ...secondAt, reads: '2041-03-01', adoption: 9205,
    }),
    entry(3, 'document:document:comment', { comment: 9206, version: 'carried-statutes@2', quote: 'Every member', anchor: null, text: commit('d') }),
    entry(4, 'document:document:comment', { comment: 9207, version: 'carried-statutes@2', quote: null, anchor: null, text: commit('e') }, ana),
    entry(5, 'membership:member:erase', { erasure: { $erasure: { subject: camille, erased: ['profile'], restricted: [] } } }, ana),
  ]
  const state = replay(logged)
  assert.deepEqual(state.generations.get('carried-statutes@2 m-2041-002'), {
    document: 'carried-statutes', version: 'carried-statutes@2', motion: 'm-2041-002', day: '2041-03-01', circle: 'ag',
  })
  assert.deepEqual([...state.comments.values()].map((c) => [c.id, c.text.commitment]), [[9202, null], [9206, null], [9207, 'e'.repeat(64)]])
  // The same log folded as `cella.fold_log` does: the founding's carried
  // rows, in place of every document table's, each of document's entries
  // by its own fold, then each entry's erasures.
  await db.query('SAVEPOINT carried')
  await db.query(`DELETE FROM cella.commitment WHERE field = 'document.comment.text'`)
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  await fold(logged.slice(1))
  // Held as `cella test e2e` holds a scope, by `against`.
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
