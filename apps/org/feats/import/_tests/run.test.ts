// The record of imports alone, on a database holding only the app's core
// and this feat: a run recorded as the importer on the verdict date, its
// lines counted as settled or refused, and the run evolve makes from its
// entry, from none; and `import.records` refusing a run that is not the
// one its write names; a call of two records records both as one entry.
// Run by `cella test slice import`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import * as api from '../server/api/index.ts'
import { against, run, runs } from '../server/api/index.ts'
import { replay, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const scope = 'test.example'
const camille = 'camille@test.example'
const as: Deps = { db, actor: camille, sign: signer(scope, camille, fixture(camille, 'laptop')) }
// The record called with one item, answering its write's outcome.
const record = single(api.recordRun)

before(async () => {
  await db.connect()
  // Every actor holds every power, in place of core's guard on every power,
  // which reads seats and mandates this test does not make.
  // Every feature is enabled everywhere too, in place of core's guard on
  // enabling, which reads a layout this test does not make.
  await db.query(`DELETE FROM cella.guard WHERE fn IN ('circle_person.empowered(jsonb)'::regprocedure, 'circle.enabling(jsonb)'::regprocedure)`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
})

after(async () => {
  await db.end()
})

test('a run is recorded as its importer on the day, its lines counted', async () => {
  const lines = [
    { line: 2, label: 'ana@test.example', op: 'membership:member:invite', state: 'settled' as const, entry: 4 },
    { line: 3, label: 'line 3', op: 'membership:member:invite', state: 'failed' as const, reason: 'a member needs an address and a name' },
    { line: 4, label: 'bo@test.example', op: 'membership:member:invite', state: 'refused' as const, reason: 'no device' },
  ]
  const out = await record({ kind: 'members', name: 'members.csv', dry: true, lines }, as)
  assert.equal(out.state, 'settled', out.state === 'refused' ? out.reason : '')
  const [r] = await run(db, ['im-0001'])
  assert.deepEqual({ kind: r?.kind, actor: r?.actor, day: r?.day, dry: r?.dry, settled: r?.settled, refused: r?.refused }, {
    kind: 'members', actor: camille, day: '2026-10-24', dry: true, settled: 1, refused: 2,
  })
  assert.deepEqual(r?.lines.map((l) => l.state), ['settled', 'failed', 'refused'])
  assert.equal((await runs(db)).length, 1)
})

test('a record writes the run evolve makes from its entry, from none', async () => {
  const { rows } = await db.query<Entry>(
    `SELECT n::int, op, actor, to_char(date, 'YYYY-MM-DD') AS date, form AS payload, coalesce(form -> '$v', '{}') AS v FROM cella.log WHERE op = 'import:run:record' ORDER BY n`,
  )
  assert.deepEqual(await against(db, replay(rows)), [])
  assert.deepEqual([...replay(rows).keys()], ['im-0001'])
})

test('the counts hold the lines, and the guard refuses a run the write does not name', async () => {
  await db.query('BEGIN')
  try {
    await assert.rejects(
      db.query(`INSERT INTO import.run (kind, name, actor, day, dry, settled, refused, lines) VALUES ('members', 'x.csv', $1, '2026-10-24', true, 2, 0, '[]')`, [camille]),
      /run_check/,
    )
  } finally {
    await db.query('ROLLBACK')
  }
  const guard = async (payload: object) => (await db.query<{ r: string | null }>('SELECT import.records($1) AS r', [payload])).rows[0].r
  assert.equal(await guard({ run: 'im-0009' }), 'no run im-0009. Name the run the write recorded.')
  // Outside a write no one acts, so no run was recorded by it.
  assert.equal(await guard({ run: 'im-0001', kind: 'members', dry: true, settled: 1, refused: 2 }), 'im-0001 was not recorded by this write. Record your own import today.')
})

test('a call of two records records both, each its own run, as one entry signed once', async () => {
  const out = await api.recordRun([
    { kind: 'members', name: 'members.csv', dry: false, lines: [] },
    { kind: 'members', name: 'more.csv', dry: true, lines: [] },
  ], as)
  assert.deepEqual(out.refused, [])
  const [first, second] = out.applied.map((r) => r.run)
  assert.equal(out.applied.length, 2)
  assert.notEqual(first, second, 'each its own run')
  const { rows } = await db.query<{ runs: string[] }>(`SELECT array_agg(i ->> 'run' ORDER BY o) AS runs FROM cella.log, cella.items(form) WITH ORDINALITY AS t(i, o) WHERE n = $1`, [out.entry])
  assert.deepEqual(rows[0].runs, [first, second], 'the one entry logs each record in the call\'s order')
  assert.deepEqual((await run(db, [second, 'im-9999', first])).map((r) => r.name), ['more.csv', 'members.csv'], 'a read by ids answers in their order, one not there left out')
})
