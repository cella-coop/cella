// A feat's change flag, read off and then on for this scope, its
// database: `flagged` reads what `cella migrate` declared from the feat's
// `feat.toml` and the operator turned on by `cella.turn`, which no member
// reaches; a flag no feat declares is refused, never read as off. Run by
// `cella test slice db`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { flagged, flags } from '../src/index.ts'

const db = new pg.Client()

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  // What `cella migrate` writes of a feat declaring `flags = ["split"]`.
  await db.query(`INSERT INTO cella.flag (feat, name) VALUES ('expense', 'split')`)
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a declared flag reads off until the operator turns it on for the scope, then on', async () => {
  assert.equal(await flagged(db, 'expense', 'split'), false)
  assert.deepEqual(await flags(db), { 'expense.split': false })
  await db.query(`SELECT cella.turn('expense', 'split', true)`)
  assert.equal(await flagged(db, 'expense', 'split'), true)
  assert.deepEqual(await flags(db), { 'expense.split': true })
  await db.query(`SELECT cella.turn('expense', 'split', false)`)
  assert.equal(await flagged(db, 'expense', 'split'), false)
})

test('the app reads a flag and never turns one', async () => {
  await db.query('SAVEPOINT app')
  await db.query('SET LOCAL ROLE cella_app')
  assert.equal(await flagged(db, 'expense', 'split'), false)
  await assert.rejects(db.query(`SELECT cella.turn('expense', 'split', true)`), /permission denied/)
  await db.query('ROLLBACK TO SAVEPOINT app')
})

test('a flag no feat declares is refused, read or turned', async () => {
  await db.query('SAVEPOINT undeclared')
  await assert.rejects(flagged(db, 'expense', 'merge'), /no flag merge of expense: declare it in its feat\.toml/)
  await db.query('ROLLBACK TO SAVEPOINT undeclared')
  await assert.rejects(db.query(`SELECT cella.turn('expense', 'merge', true)`), /no flag merge of expense: the build declares expense split/)
  await db.query('ROLLBACK TO SAVEPOINT undeclared')
})
