// Core person's folds, on a database holding the app's core and this
// feat (`server/drivers/pg/007-folds.sql`): each entry as the log keeps it, a personal
// value as its commitment, applied by the fold below the notary, as
// `cella fold` applies it; a folded column reads `redacted` and its
// commitment as the source's would. Run by `cella test slice person`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const camille = 'camille@lanterne.example'
const laptop = 'aa'.repeat(32)
const phone = 'bb'.repeat(32)
const commit = (c: string) => ({ $commit: c.repeat(64) })
const fold = async (fn: string, n: number, op: string, payload: unknown, date = '2026-10-24') =>
  db.query(`SELECT person.${fn}($1)`, [{ n, op, actor: camille, date, cause: null, payload }])
const one = async <R>(sql: string, values: unknown[] = []) => (await db.query(sql, values)).rows[0] as R

before(async () => {
  await db.connect()
})

after(async () => {
  await db.end()
})

test('an invitation enters a person new to the scope by their name\'s commitment, and an acceptance enrols their first device', async () => {
  await fold('fold_entering', 2, 'membership:member:invite', { member: camille, invited: '2026-10-24', name: commit('1') })
  await fold('fold_enrolling', 3, 'membership:member:accept', { member: camille, key: laptop, label: commit('2'), device: commit('3') }, '2026-10-25')
  assert.deepEqual(await one('SELECT name FROM person.person WHERE address = $1', [camille]), { name: 'redacted' })
  assert.deepEqual(await one(`SELECT label, to_char(enrolled, 'YYYY-MM-DD') AS enrolled, enrolled_by FROM person.device WHERE key = decode($1, 'hex')`, [laptop]), {
    label: 'redacted',
    enrolled: '2026-10-25',
    enrolled_by: null,
  })
  assert.deepEqual(await one(`SELECT cella.committed('person.person.name', $1, 'redacted') AS c`, [camille]), { c: '1'.repeat(64) })
  assert.deepEqual(await one(`SELECT cella.committed('person.device.label', $1, 'redacted') AS c`, [camille]), { c: '3'.repeat(64) })
})

test('a device enrolled by another is named by it, a profile writes its fields\' commitments, and a revocation holds', async () => {
  await fold('fold_enrol', 4, 'person:device:enrol', { address: camille, key: phone, alg: 'ed25519', label: commit('4'), by: laptop, enrolled: '2026-10-26' }, '2026-10-26')
  await fold('fold_enrol', 5, 'person:device:enrol', { address: camille, key: phone, alg: 'ed25519', label: commit('5'), by: laptop, enrolled: '' }, '2026-10-26')
  assert.deepEqual(await one(`SELECT encode(enrolled_by, 'hex') AS by FROM person.device WHERE key = decode($1, 'hex')`, [phone]), { by: laptop })
  await fold('fold_profile', 6, 'person:person:profile', { person: camille, fields: ['email', 'phone'], values: { email: commit('6'), phone: null } })
  assert.deepEqual(await one('SELECT name, email, phone FROM person.person WHERE address = $1', [camille]), { name: 'redacted', email: 'redacted', phone: null })
  await fold('fold_revoke', 7, 'person:device:revoke', { key: phone, revoked: '2026-10-27' }, '2026-10-27')
  assert.deepEqual(await one(`SELECT to_char(revoked, 'YYYY-MM-DD') AS revoked FROM person.device WHERE key = decode($1, 'hex')`, [phone]), { revoked: '2026-10-27' })
})

test('an agent\'s device its operator enrols folds as a first device does, and its operator\'s revocation holds', async () => {
  const scribe = 'scribe@lanterne.example'
  const key = 'cc'.repeat(32)
  await fold('fold_enrolling', 9, 'circle-person:device:enrol', { agent: scribe, circle: 'assembly', key, alg: 'ed25519', label: commit('9') }, '2026-10-28')
  assert.deepEqual(await one(`SELECT address, label, to_char(enrolled, 'YYYY-MM-DD') AS enrolled, enrolled_by FROM person.device WHERE key = decode($1, 'hex')`, [key]), {
    address: scribe,
    label: 'redacted',
    enrolled: '2026-10-28',
    enrolled_by: null,
  })
  assert.deepEqual(await one(`SELECT cella.committed('person.device.label', $1, 'redacted') AS c`, [scribe]), { c: '9'.repeat(64) })
  await fold('fold_revoke', 10, 'circle-person:device:unenrol', { agent: scribe, circle: 'assembly', key, revoked: '2026-10-29' }, '2026-10-29')
  assert.deepEqual(await one(`SELECT to_char(revoked, 'YYYY-MM-DD') AS revoked FROM person.device WHERE key = decode($1, 'hex')`, [key]), { revoked: '2026-10-29' })
})

test('a disclosure sets whether the person\'s own figures follow open books\' rule, off until they opt in', async () => {
  const discloses = async () => one<{ discloses: boolean }>('SELECT discloses FROM person.person WHERE address = $1', [camille])
  assert.deepEqual(await discloses(), { discloses: false })
  await fold('fold_disclose', 13, 'person:person:disclose', { person: camille, discloses: true }, '2026-10-30')
  assert.deepEqual(await discloses(), { discloses: true })
  await fold('fold_disclose', 14, 'person:person:disclose', { person: camille, discloses: false }, '2026-10-31')
  assert.deepEqual(await discloses(), { discloses: false })
})

test('a value the log keeps plain refuses to fold, naming its field', async () => {
  await assert.rejects(
    fold('fold_profile', 8, 'person:person:profile', { person: camille, fields: ['phone'], values: { phone: '+33 6 00 00 00 00' } }),
    /entry 8 keeps the person.person.phone of camille@lanterne.example as .*, not as its commitment/,
  )
})

test('an agent brought in by core\'s graft is entered of kind agent, by its name\'s commitment, in the circle its entry names', async () => {
  const crier = 'crier@lanterne.example'
  const circle = await one<{ id: string }>('SELECT circle.assembly() AS id')
  await fold('fold_agent', 12, 'circle-person:agent:add', { agent: crier, circle: circle.id, operated: `person:${camille}`, name: commit('c') }, '2026-10-29')
  assert.deepEqual(await one('SELECT circle, kind, name FROM person.person WHERE address = $1', [crier]), { circle: circle.id, kind: 'agent', name: 'redacted' })
  assert.deepEqual(await one(`SELECT cella.committed('person.person.name', $1, 'redacted') AS c`, [crier]), { c: 'c'.repeat(64) })
})
