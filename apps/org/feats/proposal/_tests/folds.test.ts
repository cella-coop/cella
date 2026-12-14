// The proposal feat's folds (`server/drivers/pg/004-folds.sql`, `005-body.sql`), on a
// database holding the app's core and this feat, in a transaction rolled
// back after: a proposal folds drafted under its id on the entry's day,
// its title as its commitment and its actor its first author; its body
// set to a save's snapshot; a revision frozen from the body under the
// number its entry names, and one hashing otherwise refused, naming both;
// published, an author added, adopted at a revision by a motion, and
// another withdrawn. Run by `cella test slice proposal`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { createDoc, edits } from '@cella/org-body/models'

const db = new pg.Client()
const sacha = 'sacha@folded.example'
const noa = 'noa@folded.example'
const commitment = { $commit: 'cd'.repeat(32) }

const one = async <R>(sql: string, values: unknown[] = []) => (await db.query(sql, values)).rows[0] as R
const fold = (fn: string, n: number, op: string, date: string, payload: unknown, actor = sacha) =>
  db.query(`SELECT proposal.${fn}($1)`, [{ n, op, actor, date, cause: null, payload }])
const proposal = (id: string) =>
  one(`SELECT title, state, to_char(created, 'YYYY-MM-DD') AS created, to_char(opened, 'YYYY-MM-DD') AS opened,
              to_char(ended, 'YYYY-MM-DD') AS ended, motion, adopted FROM proposal.proposal WHERE id = $1`, [id])
const snapshot = (text: string) => {
  const doc = createDoc(9n)
  edits.paste(doc, undefined, 0, [{ type: 'paragraph', runs: [{ text }], children: [] }])
  return Buffer.from(doc.export({ mode: 'snapshot' })).toString('hex')
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await db.query(`INSERT INTO person.person (circle, address, name) VALUES (circle.assembly(), $1, 'Sacha'), (circle.assembly(), $2, 'Noa')`, [sacha, noa])
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a proposal folds drafted, written, revised, published, co-authored and adopted', async () => {
  const ag = (await one<{ id: string }>('SELECT circle.assembly() AS id')).id
  await fold('fold_draft', 1, 'proposal:proposal:draft', '2041-01-10', { proposal: 'p-9001', circle: ag, joint: null, created: '2041-01-10', title: commitment })
  assert.deepEqual(await proposal('p-9001'), { title: 'redacted', state: 'draft', created: '2041-01-10', opened: null, ended: null, motion: null, adopted: null })
  assert.deepEqual(await one(`SELECT person, to_char(joined, 'YYYY-MM-DD') AS joined FROM proposal.author WHERE proposal = 'p-9001'`), { person: sacha, joined: '2041-01-10' })
  await fold('fold_body_save', 2, 'proposal:body:save', '2041-01-11', { proposal: 'p-9001', circle: ag, snapshot: snapshot('Open on Saturdays.') })
  const { hash } = await one<{ hash: string }>(`SELECT encode(cella.document_hash(body), 'hex') AS hash FROM proposal.proposal WHERE id = 'p-9001'`)
  await db.query('SAVEPOINT stray')
  await assert.rejects(
    fold('fold_revise', 3, 'proposal:proposal:revise', '2041-01-12', { proposal: 'p-9001', circle: ag, revision: 1, hash: 'ab'.repeat(32), note: '' }),
    /entry 3 revises p-9001 as abab.*, where the fold finds [0-9a-f]{64}/,
  )
  await db.query('ROLLBACK TO SAVEPOINT stray')
  await fold('fold_revise', 3, 'proposal:proposal:revise', '2041-01-12', { proposal: 'p-9001', circle: ag, revision: 1, hash, note: 'First draft' })
  assert.deepEqual(await one(`SELECT id, note, to_char(revised, 'YYYY-MM-DD') AS revised FROM proposal.revision WHERE proposal = 'p-9001'`), { id: 'p-9001@1', note: 'First draft', revised: '2041-01-12' })
  await fold('fold_publish', 4, 'proposal:proposal:publish', '2041-01-13', { proposal: 'p-9001', circle: ag, opened: '2041-01-13' })
  await fold('fold_author_add', 5, 'proposal:author:add', '2041-01-14', { proposal: 'p-9001', circle: ag, person: noa, joined: '2041-01-14' })
  assert.equal((await one<{ n: string }>(`SELECT count(*) AS n FROM proposal.author WHERE proposal = 'p-9001'`)).n, '2')
  await fold('fold_adopt', 6, 'proposal:proposal:adopt', '2041-02-01', { proposal: 'p-9001', circle: ag, revision: 1, motion: 'm-2041-004', adopted: '2041-02-01' })
  assert.deepEqual(await proposal('p-9001'), { title: 'redacted', state: 'adopted', created: '2041-01-10', opened: '2041-01-13', ended: '2041-02-01', motion: 'm-2041-004', adopted: 1 })
})

test('a draft folds withdrawn on the entry\'s day', async () => {
  const ag = (await one<{ id: string }>('SELECT circle.assembly() AS id')).id
  await fold('fold_draft', 10, 'proposal:proposal:draft', '2041-03-01', { proposal: 'p-9002', circle: ag, joint: null, created: '2041-03-01', title: commitment })
  await fold('fold_withdraw', 11, 'proposal:proposal:withdraw', '2041-03-02', { proposal: 'p-9002', circle: ag, ended: '2041-03-02' })
  assert.deepEqual(await proposal('p-9002'), { title: 'redacted', state: 'withdrawn', created: '2041-03-01', opened: null, ended: '2041-03-02', motion: null, adopted: null })
})
