// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding only the app's core, in a transaction rolled back
// after, from no person: the log folded by person's SQL folds and
// replayed by its evolve gives the same people, devices and commitments,
// row for row, what a feat's write brought of a person read by person's
// own keys, a revoked device and two erasures among them; evolve refuses
// a person or a device made twice and a device enrolled by none there
// is, as the tables' keys refuse them; and replay starts from the people
// and devices the founding carried. Run by `cella test slice person`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { replay, versions, type Hosts, type Logged } from '../shared/models/index.ts'

const db = new pg.Client()
const camille = 'camille@evolved.example'
const sacha = 'sacha@evolved.example'
const margaux = 'margaux@evolved.example'
const laptop = 'c1'.repeat(32)
const phone = 'c2'.repeat(32)
const sachas = 'c3'.repeat(32)
const commit = (c: string) => ({ $commit: c.repeat(64) })

const entry = (n: number, op: string, payload: Record<string, unknown>, date = '2041-02-03', actor = camille): Logged => ({ n, op, actor, date, payload, v: versions })

// What the feats' writes brought of a person, by person's own keys, as
// the shell that replays reads them (`_e2e/fold.ts`).
const hosts: Hosts = (e) => {
  const p = e.payload
  switch (e.op) {
    case 'membership:member:invite':
      return p.name === undefined ? null : { entered: { address: String(p.member), name: p.name } }
    case 'membership:member:accept':
      return { enrolled: { address: String(p.member), key: String(p.key), alg: 'ed25519', label: p.device } }
    case 'employment:worker:hire':
      return {
        entered: p.entered === undefined ? null : { address: String(p.worker), name: p.entered },
        enrolled: { address: String(p.worker), key: String(p.key), alg: 'ed25519', label: p.label },
      }
    case 'contact:contact:add': {
      const entered = p.entered as Record<string, unknown> | undefined
      const values = p.values as Record<string, unknown>
      return entered ? { entered: { address: String(values.person), name: entered.name, email: entered.email, phone: entered.phone } } : null
    }
  }
  return null
}

// The fixture log: Camille invited and taking up the invitation on her
// laptop, Sacha hired with his device, Margaux entered as a contact with
// her email, Camille enrolling her phone from her laptop, setting her
// email and phone, then her name, revoking her phone and erasing her
// contact details; Sacha's profile erased, an invitation of someone
// known, which enters no one, and another feat's entry, which writes no
// person.
const log = (): Logged[] => [
  entry(2, 'membership:member:invite', { member: camille, name: commit('1') }, '2041-02-01'),
  entry(3, 'membership:member:accept', { member: camille, key: laptop, device: commit('2') }, '2041-02-02'),
  entry(4, 'employment:worker:hire', { worker: sacha, name: 'Sacha', entered: commit('3'), key: sachas, label: commit('4') }, '2041-02-02'),
  entry(5, 'contact:contact:add', { values: { person: margaux }, entered: { name: commit('5'), email: commit('6'), phone: null } }),
  entry(6, 'person:device:enrol', { address: camille, key: phone, alg: 'ed25519', label: commit('7'), by: laptop, enrolled: '2041-02-03' }),
  entry(7, 'person:person:profile', { person: camille, fields: ['email', 'phone'], values: { email: commit('8'), phone: commit('9') } }),
  entry(8, 'person:person:profile', { person: camille, fields: ['name'], values: { name: commit('a') } }),
  entry(9, 'person:device:revoke', { key: phone, revoked: '2041-02-04' }, '2041-02-04'),
  entry(10, 'person:person:forget', { person: camille, erasure: { $erasure: { subject: camille, erased: ['contact'], restricted: [] } } }, '2041-02-04'),
  entry(11, 'membership:member:erase', { member: sacha, erasure: { $erasure: { subject: sacha, erased: ['profile'], restricted: [] } } }, '2041-02-05', sacha),
  entry(12, 'membership:member:invite', { member: sacha }, '2041-02-05'),
  entry(13, 'task:task:create', { task: 't-1009', title: 'Not a person' }),
]

// Each op's fold, as `007-folds.sql` registers them.
const folds: Record<string, string> = {
  'person:device:enrol': 'fold_enrol',
  'person:device:revoke': 'fold_revoke',
  'person:person:profile': 'fold_profile',
  'person:person:disclose': 'fold_disclose',
  'person:person:forget': 'fold_forget',
  'membership:member:invite': 'fold_entering',
  'membership:member:accept': 'fold_enrolling',
  'employment:worker:hire': 'fold_hire',
  'contact:contact:add': 'fold_contact',
}

// Folds each entry as `cella.fold_log` does: by person's fold of its op,
// then the entry's erasures.
async function fold(entries: Logged[]) {
  for (const e of entries) {
    const fn = folds[e.op]
    if (fn) {
      await db.query(`SELECT person.${fn}($1)`, [{ ...e, cause: null }])
    }
    await db.query('SELECT cella.fold_erasures($1, $2)', [e.n, e.payload])
  }
}

// From no person, no device and no commitment to one: what another slice
// test of person's left is rolled back with the rest.
async function empty() {
  await db.query('DELETE FROM person.device')
  await db.query('DELETE FROM person.person')
  await db.query(`DELETE FROM cella.commitment WHERE field LIKE 'person.%'`)
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await empty()
  await fold(log())
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve gives the same people, devices and commitments, row for row', async () => {
  const state = replay(log(), hosts)
  assert.deepEqual([...state.people.keys()].sort(), [camille, margaux, sacha])
  assert.deepEqual([...state.devices.keys()].sort(), [laptop, phone, sachas])
  assert.deepEqual(state.devices.get(phone), {
    key: phone, alg: 'ed25519', address: camille, label: { commitment: '7'.repeat(64), n: 6 }, enrolled: '2041-02-03', enrolled_by: laptop, revoked: '2041-02-04',
  })
  // Camille's erasure took her email's and phone's commitments, and left
  // her name's; Sacha's took his name's and his device's label's.
  assert.deepEqual(state.people.get(camille), {
    address: camille, name: { commitment: 'a'.repeat(64), n: 8 }, email: { commitment: null, n: 7 }, phone: { commitment: null, n: 7 }, discloses: false,
  })
  assert.deepEqual(state.people.get(sacha)?.name, { commitment: null, n: 4 })
  assert.deepEqual(state.people.get(margaux)?.phone, null)
  assert.deepEqual([...state.commitments.keys()].filter((c) => c.includes(camille)).sort(), [
    `person.device.label ${camille} 3 ${'2'.repeat(64)}`,
    `person.device.label ${camille} 6 ${'7'.repeat(64)}`,
    `person.person.name ${camille} 2 ${'1'.repeat(64)}`,
    `person.person.name ${camille} 8 ${'a'.repeat(64)}`,
  ])
  assert.deepEqual(await against(db, state), [])
})

// A person opts their own figures into open books' disclosure rule and
// out again, each their own write; everyone starts out, and a
// disclosure of no one the scope knows changes nothing.
test('a disclosure folds and replays alike, in and out, off for everyone until they opt in', async () => {
  const disclosed = [
    ...log(),
    entry(14, 'person:person:disclose', { person: camille, discloses: true }, '2041-02-06'),
    entry(15, 'person:person:disclose', { person: margaux, discloses: true }, '2041-02-06', margaux),
    entry(16, 'person:person:disclose', { person: margaux, discloses: false }, '2041-02-07', margaux),
    entry(17, 'person:person:disclose', { person: 'nobody@evolved.example', discloses: true }, '2041-02-07', 'nobody@evolved.example'),
  ]
  assert.deepEqual([...replay(log(), hosts).people.values()].map((p) => p.discloses), [false, false, false])
  const state = replay(disclosed, hosts)
  assert.deepEqual([state.people.get(camille)?.discloses, state.people.get(margaux)?.discloses, state.people.get(sacha)?.discloses], [true, false, false])
  assert.equal(state.people.has('nobody@evolved.example'), false)
  await db.query('SAVEPOINT disclosed')
  await fold(disclosed.slice(log().length))
  assert.deepEqual(await against(db, state), [])
  assert.match((await against(db, replay(log(), hosts))).join('\n'), new RegExp(`^person ${camille}: evolved .*"discloses":false.*, folded .*"discloses":true`, 'm'))
  await db.query('ROLLBACK TO SAVEPOINT disclosed')
})

test('replay equality names a device the log enrols that the fold left out, and a revocation it did not fold', async () => {
  const more = [...log(), entry(14, 'person:device:enrol', { address: camille, key: 'c4'.repeat(32), alg: 'ed25519', label: commit('b'), by: laptop, enrolled: '2041-02-06' }, '2041-02-06')]
  assert.match((await against(db, replay(more, hosts))).join('\n'), new RegExp(`^device ${'c4'.repeat(32)}: evolved .*, folded nothing$`, 'm'))
  const unrevoked = log().filter((e) => e.op !== 'person:device:revoke')
  assert.match((await against(db, replay(unrevoked, hosts))).join('\n'), new RegExp(`^device ${phone}: evolved .*"revoked":null.*, folded .*"revoked":"2041-02-04"`, 'm'))
})

test('evolve refuses what person.person and person.device refuse: a person or a device made twice, a device enrolled by none there is', () => {
  assert.throws(() => replay([...log(), entry(14, 'membership:member:invite', { member: camille, name: commit('b') })], hosts), /entry 14 enters camille@evolved.example, who is already there/)
  assert.throws(
    () => replay([...log(), entry(14, 'person:device:enrol', { address: sacha, key: laptop, alg: 'ed25519', label: commit('b'), by: sachas, enrolled: '2041-02-06' })], hosts),
    /entry 14 enrols device c1c1c1c1c1c1c1c1, which is already there/,
  )
  assert.throws(
    () => replay([...log(), entry(14, 'person:device:enrol', { address: sacha, key: 'c5'.repeat(32), alg: 'ed25519', label: commit('b'), by: 'c6'.repeat(32), enrolled: '2041-02-06' })], hosts),
    /entry 14 enrols device c5c5c5c5c5c5c5c5 by device c6c6c6c6c6c6c6c6, which is not there/,
  )
  assert.throws(() => replay([...log(), entry(14, 'person:person:profile', { person: sacha, fields: ['phone'], values: { phone: '+33 6' } })], hosts), /not as its commitment/)
})

test('replay refuses an entry holding no version of an event its op makes, as a log made before the notary stamped them', () => {
  assert.throws(() => replay([{ ...entry(2, 'employment:worker:hire', { worker: sacha, entered: commit('3'), key: sachas, label: commit('4') }), v: { hired: 1, entered: 1 } }], hosts), /entry 2, employment:worker:hire, holds no version of enrolled/)
})

test('replay starts from the people and devices the founding carried', async () => {
  // The founding carries each table's rows, a personal value as its
  // commitment and a key as `\x…` (`cella.carry`).
  const ines = 'ines@evolved.example'
  const person = { circle: 'ci-0001', address: ines, kind: 'person', name: commit('d'), email: null, phone: commit('e'), discloses: false }
  const device = { circle: 'ci-0001', key: `\\x${'c7'.repeat(32)}`, alg: 'ed25519', address: ines, label: commit('f'), enrolled: '2040-12-01', enrolled_by: null, revoked: null }
  const founding = entry(1, 'membership-motion:scope:found', {
    carried: { tables: [{ table: 'person.person', rows: [person] }, { table: 'person.device', rows: [device] }] },
  })
  const logged = [founding, entry(2, 'person:person:profile', { person: ines, fields: ['email'], values: { email: commit('0') } })]
  const state = replay(logged, hosts)
  assert.deepEqual(state.people.get(ines), { address: ines, name: { commitment: 'd'.repeat(64), n: 1 }, email: { commitment: '0'.repeat(64), n: 2 }, phone: { commitment: 'e'.repeat(64), n: 1 }, discloses: false })
  assert.deepEqual(state.devices.get('c7'.repeat(32))?.enrolled_by, null)
  // The same log folded as `cella.fold_log` does: the founding's carried
  // rows, then each of person's entries by its fold.
  await db.query('SAVEPOINT carried')
  await empty()
  const circle = (await db.query<{ c: string }>('SELECT circle.assembly() AS c')).rows[0].c
  const tables = [{ table: 'person.person', rows: [{ ...person, circle }] }, { table: 'person.device', rows: [{ ...device, circle }] }]
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { tables, sequences: {} }])
  await fold(logged.slice(1))
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
