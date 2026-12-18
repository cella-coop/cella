// Field alone, on a database holding only the app's core: each type's
// values, fitting and not; what `field.defines` and `field.fills`
// refuse, in their rules' words, a define on a kind no socket plugs and
// one of a type its kind's socket does not accept among them; a value set, replaced and cleared; the app role reads no field and no
// value but through `field.fields`; and how a define and a fill fold. Run
// by `cella test slice field`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { filling as fills } from '../server/handlers/field.ts'
import { fields, postgres } from '../server/drivers/pg/fields.ts'
import { parsed, properties, typed } from '../shared/models/index.ts'

const db = new pg.Client()

// Who reads, on the app's role as the server connects, which holds no
// select on `field.field` or `field.value` at all.
const app = new pg.Client({ user: 'cella_app' })

const camille = 'camille@test.example'

// A fill inside a write's transaction, on the Fields port's pg driver.
const filling = (tx: pg.Client, input: Parameters<typeof fills>[1]) => fills(tx, input, postgres)

const one = async <R>(sql: string, values: unknown[] = []) => (await db.query(sql, values)).rows[0] as R

// A field defined as its fold defines it, by an entry of the log.
const define = (id: string, kind: string, circle: string, name: string, type: string) =>
  db.query(`SELECT field.fold_define($1)`, [{ n: 1, actor: camille, date: '2026-10-24', payload: { field: id, circle, kind, name, type } }])

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-10-24'`)
  await define('fd-0001', 'tasks', 'web', 'Estimate', 'number')
  await define('fd-0002', 'tasks', 'web', 'Budget', 'money')
  await define('fd-0003', 'tasks', 'brand', 'Brief', 'text')
})

after(async () => {
  await app.end()
  await db.end()
})

test('each type holds only its own values, and null clears any', async () => {
  const fits = async (type: string, value: unknown) => (await one<{ f: boolean }>('SELECT field.fits($1, $2::jsonb) AS f', [type, JSON.stringify(value)])).f
  for (const [type, good, bad] of [
    ['text', 'two days', ['', '   ', 3]],
    ['number', 2.5, ['2.5', 'x']],
    ['money', { amount: 1250, currency: 'EUR' }, [{ amount: 12.5, currency: 'EUR' }, { amount: 1250, currency: 'eur' }, { amount: 1250 }, { amount: 1, currency: 'EUR', more: 1 }]],
    ['date', '2026-10-24', ['2026-02-30', '24/10/2026']],
    ['ref', 'tasks/t-1001', ['t-1001', 'Tasks/t-1']],
  ] as const) {
    assert.equal(await fits(type, good), true, `${type} ${JSON.stringify(good)}`)
    assert.equal(await fits(type, null), true, `${type} null`)
    for (const b of bad) {
      assert.equal(await fits(type, b), false, `${type} ${JSON.stringify(b)}`)
    }
  }
  assert.equal(await fits('percent', 3), false)
})

test('what field.defines refuses, in its words', async () => {
  // Tasks take four of core's types, as task's plug says; core alone
  // plugs no kind, so the row is the test's.
  await db.query(`INSERT INTO field.socket (kind, types, owner) VALUES ('tasks', ARRAY['text', 'number', 'money', 'date'], 'task')`)
  const says = async (payload: object) => (await one<{ r: string | null }>('SELECT field.defines($1) AS r', [payload])).r
  const fitting = { field: 'fd-0001', circle: 'web', kind: 'tasks', name: 'Estimate', type: 'number' }
  try {
    assert.equal(await says(fitting), null)
    assert.match((await says({ ...fitting, circle: '' })) ?? '', /^a field is defined in a circle/)
    assert.match((await says({ ...fitting, kind: 'Tasks' })) ?? '', /^a field is on a kind of records/)
    assert.match((await says({ ...fitting, name: ' ' })) ?? '', /^a field has a name of at most 80 characters/)
    assert.match((await says({ ...fitting, type: 'percent' })) ?? '', /^a field is of one of core's types/)
    assert.match((await says({ ...fitting, field: 'fd-9999' })) ?? '', /^the write made no field/)
    // A kind no socket plugs, people's records among them, and a type of
    // core's the kind's socket does not accept, each refused in words
    // naming what would do.
    assert.equal(await says({ ...fitting, kind: 'people' }), 'people take no custom fields. Define one on a kind whose feat plugs the field socket.')
    assert.equal(await says({ ...fitting, type: 'ref' }), 'tasks take fields of text, number, money, date alone. Choose one of them.')
  } finally {
    await db.query(`DELETE FROM field.socket WHERE kind = 'tasks'`)
  }
})

test('a value is set, replaced and cleared, the newest fill holding it, each judged by field.fills', async () => {
  // Tasks and projects plug the field socket for this test alone, each
  // record of theirs in Web; core alone plugs no kind, so the rows are the
  // test's, rolled back after.
  await db.query('BEGIN')
  try {
    await db.query(`CREATE FUNCTION field.held(id text) RETURNS jsonb LANGUAGE sql STABLE BEGIN ATOMIC SELECT jsonb_build_object('circle', 'web'); END`)
    await db.query(`INSERT INTO cella.plug (socket, kind, power, holder, owner) VALUES ('fields', 'tasks', 'tend', 'field.held(text)', 'task'), ('fields', 'projects', 'tend', 'field.held(text)', 'project')`)
    await judged()
  } finally {
    await db.query('ROLLBACK')
  }
})

// What `field.fills` says of each fill the test makes, by its write, on
// the record its payload names.
const judged = async () => {
  const unfit = async (filled: string, record = 'tasks/t-1001') =>
    (await one<{ r: string | null }>('SELECT field.fills($1) AS r', [{ record, filled }])).r
  const set = await filling(db, { field: 'fd-0001', record: 'tasks/t-1001', circle: 'web', value: 3 })
  assert.match(set.filled, /^fv-\d{4,}$/)
  assert.equal(await unfit(set.filled), null)
  assert.deepEqual((await fields(db, 'tasks/t-1001', 'web')).map((f) => [f.id, f.value]), [['fd-0001', 3], ['fd-0002', null]])
  await filling(db, { field: 'fd-0001', record: 'tasks/t-1001', circle: 'web', value: 5 })
  const budget = await filling(db, { field: 'fd-0002', record: 'tasks/t-1001', circle: 'web', value: { amount: 120000, currency: 'EUR' } })
  assert.equal(await unfit(budget.filled), null)
  assert.deepEqual((await fields(db, 'tasks/t-1001', 'web')).map((f) => f.value), [5, { amount: 120000, currency: 'EUR' }])
  const cleared = await filling(db, { field: 'fd-0001', record: 'tasks/t-1001', circle: 'web', value: null })
  assert.equal(await unfit(cleared.filled), null)
  assert.equal((await fields(db, 'tasks/t-1001', 'web'))[0].value, null)
  // Another task's fields are its own, and Brand's tasks show Brand's.
  assert.deepEqual((await fields(db, 'tasks/t-1002', 'web')).map((f) => f.value), [null, null])
  assert.deepEqual((await fields(db, 'tasks/t-1003', 'brand')).map((f) => f.name), ['Brief'])
  // Refused: a value not of its type, a field of another circle, of
  // another kind, and a fill on another record than the write names.
  assert.equal(await unfit((await filling(db, { field: 'fd-0001', record: 'tasks/t-1001', circle: 'web', value: 'three' })).filled), 'fd-0001 holds a number. Give it one.')
  assert.equal(await unfit((await filling(db, { field: 'fd-0003', record: 'tasks/t-1001', circle: 'web', value: 'x' })).filled), 'fd-0003 is not a field of tasks in web. Fill one defined there.')
  assert.equal(await unfit((await filling(db, { field: 'fd-0001', record: 'projects/p-1', circle: 'web', value: 1 })).filled, 'projects/p-1'), 'fd-0001 is not a field of projects in web. Fill one defined there.')
  assert.equal(await unfit(set.filled, 'tasks/t-1002'), 'the write filled no field on the record. Fill it with this write.')
  assert.equal(await unfit('fv-9999'), 'the write filled no field on the record. Fill it with this write.')
}

test('field.fills refuses a fill on a record of a kind that plugs no field socket', async () => {
  // Core alone plugs the socket for no kind: a fill on any record is one
  // its feat takes no custom fields on.
  const { filled } = await filling(db, { field: 'fd-0001', record: 'tasks/t-1009', circle: 'web', value: 2 })
  const { r } = await one<{ r: string | null }>('SELECT field.fills($1) AS r', [{ record: 'tasks/t-1009', field: 'fd-0001', filled }])
  assert.equal(r, 'the record takes no custom fields. Fill one on a record whose feat plugs the field socket.')
  assert.deepEqual(await one(`SELECT op FROM cella.socket WHERE socket = 'fields'`), { op: 'field:value:fill' })
})

test('the app reads no field and no value but through field.fields', async () => {
  await app.connect()
  await assert.rejects(app.query('SELECT * FROM field.field'), /permission denied for table field/)
  await assert.rejects(app.query('SELECT * FROM field.value'), /permission denied for table value/)
  const { rows } = await app.query<{ f: unknown[] }>(`SELECT field.fields('tasks/t-1001', 'web') AS f`)
  assert.equal(rows[0].f.length, 2)
})

test('a define and a fill fold as their entries name them', async () => {
  assert.deepEqual(await one(`SELECT circle, kind, name, type, definer, to_char(defined, 'YYYY-MM-DD') AS defined FROM field.field WHERE id = 'fd-0002'`), {
    circle: 'web',
    kind: 'tasks',
    name: 'Budget',
    type: 'money',
    definer: camille,
    defined: '2026-10-24',
  })
  await db.query('SELECT field.fold_filling($1)', [{ filled: 'fv-9001', field: 'fd-0003', record: 'tasks/t-1003', circle: 'brand', value: 'For print' }])
  await db.query('SELECT field.fold_filling($1)', [{ filled: 'fv-9002', field: 'fd-0003', record: 'tasks/t-1004', circle: 'brand', value: null }])
  assert.deepEqual(await one(`SELECT record, circle, value FROM field.value WHERE id = 'fv-9001'`), { record: 'tasks/t-1003', circle: 'brand', value: 'For print' })
  assert.deepEqual(await one(`SELECT value FROM field.value WHERE id = 'fv-9002'`), { value: null })
})

test('the engine draws each field by its type and reads what is typed as it', () => {
  assert.equal(parsed('number', '2,5'), 2.5)
  assert.deepEqual(parsed('money', '12.50 eur'), { amount: 1250, currency: 'EUR' })
  assert.deepEqual(parsed('money', '1 200'), { amount: 120000, currency: 'EUR' })
  assert.deepEqual(parsed('money', '5000 isk'), { amount: 5000, currency: 'ISK' })
  assert.equal(parsed('money', '12.505'), '12.505')
  assert.equal(parsed('number', 'three'), 'three')
  assert.equal(parsed('date', ' '), null)
  assert.equal(typed({ amount: 1250, currency: 'EUR' }), '12.50 EUR')
  assert.equal(typed({ amount: 5000, currency: 'ISK' }), '5000 ISK')
  const [estimate, budget] = properties(
    [
      { id: 'fd-0001', name: 'Estimate', type: 'number', value: 3 },
      { id: 'fd-0002', name: 'Budget', type: 'money', value: { amount: 1250, currency: 'EUR' } },
    ],
    'fill',
  )
  assert.deepEqual([estimate.label, estimate.value, estimate.kind, estimate.edit.number, estimate.edit.current], ['Estimate', 3, 'number', true, '3'])
  assert.deepEqual(estimate.edit.extra, [['field', 'fd-0001'], ['type', 'number']])
  assert.deepEqual([budget.value, budget.kind, budget.currency, budget.edit.current], [1250, 'money', 'EUR', '12.50 EUR'])
})
