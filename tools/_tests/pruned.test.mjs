// The sign-in `cella test pruned` makes on every pruned tree it builds,
// core alone's and each joint's with exactly its feats (tools/pruned.mjs):
// a built server that signs the member in and answers the pages they land
// on passes; one that never answers, refuses the sign-in or fails a page
// fails, saying which, so a joint whose server needs a feat it does not
// join fails its run. It runs on the dev cluster, by the PG* variables
// `cella test tools` sets, in a database of its own holding the core
// tables the sign-in enrols into, over a tree whose built server is a
// stand-in and whose sign library is the repository's.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const repo = fileURLToPath(new URL('../..', import.meta.url))
const DB = 'cella_tools_pruned'
const tree = mkdtempSync(join(tmpdir(), 'cella-pruned-'))

async function on(database, ...texts) {
  const db = new pg.Client({ database })
  await db.connect()
  try {
    for (const text of texts) {
      await db.query(text)
    }
  } finally {
    await db.end()
  }
}

before(async () => {
  mkdirSync(join(tree, 'apps/org/core/libs'), { recursive: true })
  symlinkSync(join(repo, 'apps/org/core/libs/sign'), join(tree, 'apps/org/core/libs/sign'))
  await on('postgres', `DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`, `CREATE DATABASE ${DB}`)
  await on(
    DB,
    'CREATE SCHEMA circle',
    'CREATE TABLE circle.circle (id text, name text, assembly boolean)',
    'CREATE SCHEMA person',
    'CREATE TABLE person.person (circle text, address text, name text)',
    'CREATE TABLE person.device (circle text, key bytea, alg text, address text, label text, enrolled date)',
  )
})

after(async () => {
  await on('postgres', `DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`)
  rmSync(tree, { recursive: true, force: true })
})

// Builds the stand-in server, which breaks where `breaks` says: `start`,
// as a server whose registry refuses as it loads; `sign-in`; or a page's
// path, as a page reading a slice the tree left out. Then signs in to it.
async function signIn(breaks = null) {
  const server = join(tree, 'apps/org/core/shells/web/build/index.js')
  mkdirSync(dirname(server), { recursive: true })
  writeFileSync(
    server,
    `import { createServer } from 'node:http'
const breaks = ${JSON.stringify(breaks)}
if (breaks === 'start') {
  console.error('the registry refuses: a plug its host does not offer')
  process.exit(1)
}
createServer((req, res) => {
  const path = new URL(req.url, 'http://pruned').pathname
  if (path === '/session' && req.method === 'GET') {
    res.setHeader('content-type', 'application/json')
    return res.end(JSON.stringify({ challenge: 'c0ffee', scope: 'pruned.example' }))
  }
  if (path === '/session') {
    res.setHeader('content-type', 'application/json')
    if (breaks === 'sign-in') {
      res.statusCode = 403
      return res.end(JSON.stringify({ reason: 'no such device' }))
    }
    res.setHeader('set-cookie', 'session=1; Path=/')
    return res.end('{}')
  }
  if (path === '/') {
    res.statusCode = 303
    res.setHeader('location', '/inbox')
    return res.end()
  }
  res.statusCode = path === breaks ? 500 : 200
  res.end(path === breaks ? 'meeting.meeting does not exist' : '<p>Ada Pruned</p>')
}).listen(Number(process.env.PORT), process.env.HOST)
`,
  )
  await on(DB, 'TRUNCATE circle.circle, person.person, person.device')
  return spawnSync(process.execPath, [join(repo, 'tools/pruned.mjs'), tree], { env: { ...process.env, PGDATABASE: DB }, encoding: 'utf8' })
}

test('a built server that signs the member in and answers their pages passes', async () => {
  const run = await signIn()
  assert.equal(run.status, 0, run.stderr)
  assert.match(run.stdout, /signed in as ada@pruned\.example on the pruned tree; \/inbox, \/people and \/circles answer/)
})

test('a built server that exits before it answers fails at once, saying what it said', async () => {
  const run = await signIn('start')
  assert.equal(run.status, 1)
  assert.match(run.stderr, /the pruned server exited, 1, before it answered\nthe registry refuses: a plug its host does not offer/)
})

test('a sign-in the built server refuses fails, with its reason', async () => {
  const run = await signIn('sign-in')
  assert.equal(run.status, 1)
  assert.match(run.stderr, /the sign-in was refused, 403: no such device/)
})

test('a page the built server fails, as one reading a slice the tree left out, fails, naming it', async () => {
  const run = await signIn('/people')
  assert.equal(run.status, 1)
  assert.match(run.stderr, /signed in, \/people answered 500/)
})
