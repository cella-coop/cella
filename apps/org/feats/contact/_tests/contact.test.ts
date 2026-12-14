// Contact's handlers, alone, on a database holding only the app's core
// and this feat: an add, an update and an archive write the contact
// evolve leaves, which its entries replay to, column for column; a write
// over a contact not there, an add over an id held, a contact breaking
// what its triggers hold and an erasure of a company are refused before
// the append, in its trigger's or its rule's words; and an append over a
// contact another write moved since its load is refused. Run by `cella
// test slice contact`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Db, Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { replay, type Changed, type Entry } from '../shared/models/index.ts'
import { add, archive, erase, update } from '../server/handlers/contact.ts'
import { postgres } from '../server/drivers/pg/contacts.ts'
import type { Open } from '../server/ports/index.ts'

const db = new pg.Client()
const scope = 'handlers.example'
const camille = 'camille@handlers.example'
const as: Deps = { db, actor: camille, sign: signer(scope, camille, fixture(camille, 'laptop')) }

const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : out.state)
const settledOf = <T>(out: { state: string; reason?: string; value?: T }): T => {
  assert.equal(out.state, 'settled', reason(out))
  return out.value as T
}

// The pg driver, each append it makes counted, and `after` run after each
// load, as another write landing between the two.
const counted = (after?: (tx: Db) => Promise<unknown>) => {
  const seen = { appends: 0 }
  const open: Open = (tx) => {
    const port = postgres(tx)
    return {
      ...port,
      load: async (id) => {
        const loaded = await port.load(id)
        await after?.(tx)
        return loaded
      },
      append: async (...args) => {
        seen.appends++
        return port.append(...args)
      },
    }
  }
  return { open, seen }
}

// The log's settled entries, in order, as a fold reads them.
const logged = async (): Promise<Entry[]> =>
  (
    await db.query<Entry>(
      `SELECT l.n::float8 AS n, l.op, l.actor, to_char(l.date, 'YYYY-MM-DD') AS date, i.item AS payload
       FROM cella.log l CROSS JOIN LATERAL cella.items(l.form) WITH ORDINALITY AS i(item, at)
       WHERE l.settled ORDER BY l.n, i.at`,
    )
  ).rows

// A contact's row, each personal column as whether it holds a value.
const row = async (id: string) =>
  (
    await db.query(
      `SELECT id, kind, person, form, parent, tags, client, archived,
         name IS NOT NULL AS name, email IS NOT NULL AS email, phone IS NOT NULL AS phone, address IS NOT NULL AS address
       FROM contact.contact WHERE id = $1`,
      [id],
    )
  ).rows[0]

// The contact as its entries replay it, each personal value as whether
// the log committed to one.
const replayed = async (id: string) => {
  const s = replay(await logged()).get(id)
  assert.ok(s, `the log replays ${id}`)
  const { commitments: _, name, email, phone, address, ...rest } = s
  return { ...rest, name: name !== null, email: email !== null, phone: phone !== null, address: address !== null }
}

before(async () => {
  await db.connect()
  // Every actor holds every power, and every feature is enabled
  // everywhere, in place of core's guards, which read seats, mandates and
  // a layout this test does not make; any device signs for anyone.
  await db.query(`DELETE FROM cella.guard WHERE fn IN ('circle_person.empowered(jsonb)'::regprocedure, 'circle.enabling(jsonb)'::regprocedure)`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea)', 'test')`)
})

after(async () => {
  await db.end()
})

test('an add, an update and an archive write what evolve leaves, which the log replays to', async () => {
  const { open, seen } = counted()
  const made = settledOf<Changed>(await add({ id: 'mill', name: 'The Paper Mill', form: 'SCOP SARL', tags: ['print'] }, as, open))
  assert.deepEqual(made.fields, ['name', 'form', 'tags'])
  settledOf(await add({ id: 'ana', kind: 'person', person: 'ana@handlers.example', name: 'Ana Martin', parent: 'mill' }, as, open))
  settledOf(await update({ id: 'mill', fields: { client: 'lead', email: 'hello@mill.example', address: { street: '1 rue', city: 'Lyon', postal_code: '69001', country: 'FR' } } }, as, open))
  settledOf(await update({ id: 'mill', fields: { client: 'active', form: null } }, as, open))
  settledOf(await archive({ id: 'ana' }, as, open))
  assert.equal(seen.appends, 5)
  for (const id of ['mill', 'ana']) {
    assert.deepEqual(await replayed(id), await row(id), id)
  }
  assert.deepEqual(await row('mill'), {
    id: 'mill', kind: 'company', person: null, form: null, parent: null, tags: ['print'], client: 'active', archived: false,
    name: true, email: true, phone: false, address: true,
  })
})

test('a write over a contact not there, and an add over an id held, are refused before the append', async () => {
  const { open, seen } = counted()
  assert.equal(reason(await update({ id: 'nowhere', fields: { tags: ['x'] } }, as, open)), 'no contact nowhere')
  assert.equal(reason(await archive({ id: 'nowhere' }, as, open)), 'no contact nowhere')
  assert.equal(reason(await add({ id: 'mill', name: 'Another Mill' }, as, open)), 'a contact mill exists already: give it another id')
  assert.equal(seen.appends, 0)
})

test('a contact breaking what its triggers hold is refused before the append, in their words', async () => {
  const { open, seen } = counted()
  assert.equal(reason(await update({ id: 'mill', fields: { parent: 'mill' } }, as, open)), 'mill cannot be its own parent: name another company, or none')
  assert.match(reason(await update({ id: 'ana', fields: { phone: '+33 1' } }, as, open)), /^ana is a person: their name, email and phone are core person's/)
  assert.match(reason(await add({ id: 'nobody', kind: 'person', name: 'No One' }, as, open)), /^nobody is a person contact naming no person/)
  assert.equal(seen.appends, 0)
})

test('an erasure of a company is refused by contact\'s rule before the append', async () => {
  const { open, seen } = counted()
  assert.equal(reason(await erase({ id: 'mill' }, as, open)), 'a company\'s data is not personal. Erase a person\'s contact data alone.')
  assert.equal(seen.appends, 0)
  assert.equal((await row('mill')).archived, false)
})

test('an append over a contact another write moved since its load is refused', async () => {
  const { open } = counted((tx) => tx.query(`UPDATE contact.contact SET tags = '{moved}' WHERE id = 'mill'`))
  assert.equal(reason(await update({ id: 'mill', fields: { client: 'inactive' } }, as, open)), 'mill moved on since it was read')
  assert.deepEqual((await row('mill')).tags, ['print'], 'the refusal rolled the other write back with it')
  assert.equal((await row('mill')).client, 'active')
})
