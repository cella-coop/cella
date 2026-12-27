// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding the app's core and this feat, unseeded, in a
// transaction rolled back after: the log folded by contact's SQL folds
// and replayed by its evolve gives the same contacts, row for row, each
// commitment as the fold applies it, a value replaced among them; evolve
// refuses an add of a contact there, a person keeping a name of their
// own, a company with none and an event on a contact not there, as the
// folds and triggers refuse them; replay starts from the contacts the
// founding carried, and an erasure of a person's contact data takes
// their commitments, as the folds do. Run by `cella test slice contact`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { evolve, replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const sacha = 'sacha@evolved.example'
const ana = 'ana@evolved.example'
const hex = (c: string) => ({ $commit: c.repeat(64) })

const entry = (n: number, op: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: sacha, date: '2041-02-03', payload, v: versions })
const add = (n: number, contact: string, values: Record<string, unknown>) =>
  entry(n, 'contact:contact:add', { contact, fields: Object.keys(values), values })
const update = (n: number, contact: string, values: Record<string, unknown>) =>
  entry(n, 'contact:contact:update', { contact, fields: Object.keys(values), values })
const archive = (n: number, contact: string) => entry(n, 'contact:contact:archive', { contact, fields: ['archived'], values: { archived: true } })
const erase = (n: number, contact: string, person: string) =>
  entry(n, 'contact:contact:erase', {
    contact,
    erasure: { $erasure: { subject: contact, erased: ['contact'], restricted: [] } },
    details: { $erasure: { subject: person, erased: ['contact'], restricted: [] } },
  })
const save = (n: number, contact: string) => entry(n, 'contact:body:save', { contact, snapshot: hex('0') })

// The fixture log: a company added with its name, email and tags; a
// person at it, by address; the company's email replaced and its
// address and client role set, then its email cleared, and it archived;
// the person's address set, and a body's save, which changes no row.
const log = (): Entry[] => [
  add(1, 'evolved-mill', { kind: 'company', name: hex('1'), email: hex('2'), tags: ['print'] }),
  add(2, 'evolved-ana', { kind: 'person', parent: 'evolved-mill', tags: ['lead'], person: ana }),
  update(3, 'evolved-mill', { email: hex('3'), address: hex('4'), client: 'active' }),
  update(4, 'evolved-mill', { email: null }),
  archive(5, 'evolved-mill'),
  update(6, 'evolved-ana', { address: hex('5'), form: 'freelance' }),
  save(7, 'evolved-mill'),
]

// Folds each of contact's entries by its own fold, as `cella.fold_log`
// does, then each entry's erasures.
async function fold(entries: Entry[]) {
  const by: Record<string, string> = {
    'contact:contact:add': 'contact.fold_add',
    'contact:contact:update': 'contact.fold_update',
    'contact:contact:archive': 'contact.fold_update',
    'contact:contact:erase': 'contact.fold_erase',
  }
  for (const e of entries) {
    if (by[e.op]) {
      await db.query(`SELECT ${by[e.op]}($1)`, [{ ...e, cause: null }])
    }
    await db.query('SELECT cella.fold_erasures($1, $2)', [e.n, e.payload])
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await fold(log())
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve gives the same contacts, row for row, each commitment as the fold applied it', async () => {
  const state = replay(log())
  assert.deepEqual([...state.keys()].sort(), ['evolved-ana', 'evolved-mill'])
  const mill = state.get('evolved-mill')
  assert.deepEqual([mill?.email, mill?.address?.n, mill?.client, mill?.archived], [null, 3, 'active', true])
  assert.deepEqual(mill?.commitments.map((c) => `${c.field} ${c.n}`), ['name 1', 'email 1', 'email 3', 'address 3'])
  assert.deepEqual(await against(db, state), [])
})

test('evolve refuses an add of a contact there, a person keeping a name, a company with none, and an event on a contact not there', () => {
  assert.throws(() => replay([...log(), add(8, 'evolved-mill', { name: hex('6') })]), /entry 8 adds evolved-mill, which is already there/)
  assert.throws(() => replay([...log(), update(8, 'evolved-ana', { name: hex('6') })]), /entry 8 gives evolved-ana a name, email or phone/)
  assert.throws(() => replay([...log(), update(8, 'evolved-mill', { name: null })]), /entry 8 leaves evolved-mill a company with no name/)
  assert.throws(() => evolve(null, { type: 'archived', n: 9, contact: 'evolved-nobody' }), /entry 9 has evolved-nobody archived, which the contacts do not hold/)
})

test('replay starts from the contacts the founding carried, and an erasure of a person\'s contact data takes their commitments, as the folds do', async () => {
  const circle = (await db.query<{ c: string }>('SELECT circle.assembly() AS c')).rows[0].c
  const row = {
    circle, id: 'carried-ana', kind: 'person', person: ana, name: null, form: null, email: null, phone: null, address: hex('7'),
    parent: null, tags: ['lead'], client: 'lead', archived: false, body: null,
  }
  const founding = entry(1, 'membership-motion:scope:found', { carried: { tables: [{ table: 'contact.contact', rows: [row] }] } })
  const logged = [founding, update(2, 'carried-ana', { address: hex('8') }), erase(3, 'carried-ana', ana)]
  const state = replay(logged)
  const { circle: _, body: __, ...held } = row
  assert.deepEqual(state.get('carried-ana'), { ...held, address: { commitment: null, n: 2 }, archived: true, commitments: [] })
  // The same log folded as `cella.fold_log` does: the founding's carried
  // rows, each of contact's entries by its own fold, then each entry's
  // erasures.
  await db.query('SAVEPOINT carried')
  // A scope whose log begins with this founding: none of the fixture's
  // contacts or commitments.
  await db.query('DELETE FROM contact.contact')
  await db.query(`DELETE FROM cella.commitment WHERE field LIKE 'contact.contact.%'`)
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...(founding.payload.carried as object), sequences: {} }])
  await fold(logged.slice(1))
  // Held as `cella test e2e` holds a scope, by `against`.
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
