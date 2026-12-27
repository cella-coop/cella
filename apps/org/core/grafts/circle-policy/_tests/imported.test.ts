// An imported entry's effective date, on a database holding only the
// app's core: a batch appended under its batch mandate names each entry's
// effective date under `import`, its record's earliest known date or the
// day it is imported, while the log dates each the day it is imported;
// `cella.made` dates and orders a record's entries by it, and
// `cella.effective` reads it from an import alone; and a record is
// created by its original author where the import knows or infers one,
// by the importer only where it claims none, `cella.authorship` choosing
// which claim names it. Run by `cella test
// slice circle-policy`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { fixture, signer, type Json } from '@cella/org-sign'

const db = new pg.Client()
const scope = 'test.example'
const op = 'person:person:profile'
const key = fixture('operations', 'import key')
const sign = signer(scope, 'operations', key)

const known = (date: string) => ({ author: 'unknown', date: { known: date } })
const unknown = { author: 'unknown', date: 'unknown' }
const record = (at: string, fields: Json) => ({ person: 'p-lea', provenance: { at, fields } }) as Json
const entry = async (payload: Json) => ({ op, payload, signed: { ...(await sign(op, payload)), request: payload } })

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-11-27'`)
  await db.query(`SET cella.scope = '${scope}'`)
})

after(async () => {
  await db.end()
})

test('an imported record is dated and ordered by its own days, the log keeping the day it was imported', async () => {
  const k = (await key).key
  await db.query('BEGIN')
  try {
    await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'Assembly', true) ON CONFLICT DO NOTHING`)
    await db.query(`INSERT INTO circle.circle (id, name) VALUES ('operations', 'Operations') ON CONFLICT DO NOTHING`)
    const wording = `The {circle: operations} circle holds {power: import}, to import {source: members.csv} into {slices: person} once, by the key {key: ${k}}`
    const policy = (
      await db.query<{ id: string }>(`SELECT policy.adopt('ag', 'mandate', $1, NULL, 'm-2026-040', 1, cella.verdict_date(), NULL, NULL) AS id`, [wording])
    ).rows[0].id
    await db.query('SELECT circle_policy.mandate_from($1)', [policy])
    await db.query(`SELECT cella.begin_import(decode($1, 'hex'), 'members.csv', ARRAY['person'])`, [k])
    const batch = [
      await entry(record('Members, row 2', { '*': known('2021-09-14') })),
      await entry(record('Members, row 3', { person: known('2019-05-01'), '*': unknown })),
      await entry(record('Members, row 4', { '*': unknown })),
    ]
    const out = (await db.query<{ state: string; reason: string | null }>('SELECT state, reason FROM cella.submit_import($1)', [JSON.stringify(batch)])).rows
    assert.deepEqual(
      out.map((r) => r.state),
      ['settled', 'settled', 'settled'],
      out.map((r) => r.reason).join('; '),
    )
    const log = (
      await db.query(
        `SELECT to_char(date, 'YYYY-MM-DD') AS logged, form -> 'import' ->> 'effective' AS effective, to_char(cella.effective(date, form), 'YYYY-MM-DD') AS day
         FROM cella.log ORDER BY n`,
      )
    ).rows
    assert.deepEqual(log.slice(-3), [
      { logged: '2026-11-27', effective: '2021-09-14', day: '2021-09-14' },
      { logged: '2026-11-27', effective: '2019-05-01', day: '2019-05-01' },
      { logged: '2026-11-27', effective: '2026-11-27', day: '2026-11-27' },
    ])
    const made = (
      await db.query(`SELECT id, to_char(created, 'YYYY-MM-DD') AS created, created_by, to_char(updated, 'YYYY-MM-DD') AS updated FROM cella.made(ARRAY['p-lea'])`)
    ).rows
    // Its first entry by day is the second appended, its latest the third.
    assert.deepEqual(made, [{ id: 'p-lea', created: '2019-05-01', created_by: 'operations', updated: '2026-11-27' }])
  } finally {
    await db.query('ROLLBACK')
  }
})

test('an effective date is read from an import alone, every other entry dated by the log', async () => {
  const day = async (form: object) =>
    (await db.query<{ d: string }>(`SELECT to_char(cella.effective('2026-11-27', $1), 'YYYY-MM-DD') AS d`, [form])).rows[0].d
  assert.equal(await day({ import: { id: 1, source: 'members.csv', effective: '2021-09-14' } }), '2021-09-14')
  assert.equal(await day({ import: 'r-1' }), '2026-11-27', "the import feat's run, a write's own")
  assert.equal(await day({ cents: 100 }), '2026-11-27')
})

test("an imported record is created by its author where the import knows or infers one, and by its importer only where it claims none", async () => {
  const k = (await key).key
  const by = (author: Json, date: Json = 'unknown') => ({ author, date })
  await db.query('BEGIN')
  try {
    await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'Assembly', true) ON CONFLICT DO NOTHING`)
    await db.query(`INSERT INTO circle.circle (id, name) VALUES ('operations', 'Operations') ON CONFLICT DO NOTHING`)
    const wording = `The {circle: operations} circle holds {power: import}, to import {source: members.csv} into {slices: person} once, by the key {key: ${k}}`
    const policy = (
      await db.query<{ id: string }>(`SELECT policy.adopt('ag', 'mandate', $1, NULL, 'm-2026-041', 1, cella.verdict_date(), NULL, NULL) AS id`, [wording])
    ).rows[0].id
    await db.query('SELECT circle_policy.mandate_from($1)', [policy])
    await db.query(`SELECT cella.begin_import(decode($1, 'hex'), 'members.csv', ARRAY['person'])`, [k])
    const of = (person: string, at: string, fields: Json) => ({ person, provenance: { at, fields } }) as Json
    const batch = [
      await entry(of('p-ana', 'Members, row 2', { '*': by({ known: 'ana' }, { known: '2021-09-14' }) })),
      await entry(of('p-tom', 'Members, row 3', { '*': by({ inferred: 'tom', from: "the file's owner" }) })),
      await entry(of('p-zoe', 'Members, row 4', { '*': by('unknown', { known: '2020-03-02' }) })),
    ]
    const out = (await db.query<{ state: string; reason: string | null }>('SELECT state, reason FROM cella.submit_import($1)', [JSON.stringify(batch)])).rows
    assert.deepEqual(
      out.map((r) => r.state),
      ['settled', 'settled', 'settled'],
      out.map((r) => r.reason).join('; '),
    )
    const made = (
      await db.query(
        `SELECT id, to_char(created, 'YYYY-MM-DD') AS created, created_by, authored, imported_by, to_char(imported, 'YYYY-MM-DD') AS imported
         FROM cella.made(ARRAY['p-ana', 'p-tom', 'p-zoe']) ORDER BY id`,
      )
    ).rows
    assert.deepEqual(made, [
      { id: 'p-ana', created: '2021-09-14', created_by: 'ana', authored: 'known', imported_by: 'operations', imported: '2026-11-27' },
      { id: 'p-tom', created: '2026-11-27', created_by: 'tom', authored: 'inferred', imported_by: 'operations', imported: '2026-11-27' },
      { id: 'p-zoe', created: '2020-03-02', created_by: 'operations', authored: 'unknown', imported_by: 'operations', imported: '2026-11-27' },
    ])
  } finally {
    await db.query('ROLLBACK')
  }
})

test("an import's author is the one it claims as known, else the one it infers, every field's claim before a named field's", async () => {
  const of = async (fields: object | null, imported = true) =>
    (
      await db.query<{ how: string; author: string | null }>('SELECT how, author FROM cella.authorship($1)', [
        { ...(imported ? { import: { id: 1, source: 'members.csv', effective: '2021-09-14' } } : {}), ...(fields ? { provenance: { fields } } : {}) },
      ])
    ).rows
  const claim = (author: object | string) => ({ author, date: 'unknown' })
  assert.deepEqual(await of({ name: claim({ known: 'ana' }), '*': claim({ known: 'tom' }) }), [{ how: 'known', author: 'tom' }], "every field's first")
  assert.deepEqual(await of({ name: claim({ known: 'ana' }), email: claim({ known: 'zoe' }), '*': claim('unknown') }), [{ how: 'known', author: 'zoe' }], "then the fields' by name")
  assert.deepEqual(await of({ name: claim({ known: 'ana' }), '*': claim({ inferred: 'tom', from: "the file's owner" }) }), [{ how: 'known', author: 'ana' }], 'a known one before an inferred one')
  assert.deepEqual(await of({ '*': claim({ inferred: 'tom', from: "the file's owner" }) }), [{ how: 'inferred', author: 'tom' }])
  assert.deepEqual(await of({ '*': claim('unknown') }), [{ how: 'unknown', author: null }], 'none claimed')
  assert.deepEqual(await of({ '*': claim({ known: { $commit: 'ab'.repeat(32) } }) }), [{ how: 'known', author: null }], 'a personal author, kept as its commitment, is named by no read of the log')
  assert.deepEqual(await of({ '*': claim({ known: 'ana' }) }, false), [], 'no import, no authorship')
  assert.deepEqual(await of(null), [{ how: 'unknown', author: null }])
  const carrying = async (form: object) => (await db.query<{ how: string; author: string | null }>('SELECT how, author FROM cella.authorship($1)', [form])).rows
  assert.deepEqual(
    await carrying({ carried: { tables: [{ table: 'contact.contact', rows: [{ id: 'clairval' }] }], sequences: {} } }),
    [{ how: 'unknown', author: null }],
    "the founding's carried state is an import whose author is unknown",
  )
  assert.deepEqual(
    await carrying({ carried: { tables: [], sequences: {} }, provenance: { fields: { '*': claim({ known: 'ana' }) } } }),
    [{ how: 'unknown', author: null }],
    'and claims none, whatever else its form holds',
  )
  assert.deepEqual(await carrying({ carried: 'nothing' }), [], 'a form whose carried is no state is no import')
})
