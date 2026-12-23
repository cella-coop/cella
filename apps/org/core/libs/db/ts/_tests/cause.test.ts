// A plugin's write against the notary itself: the entry it follows, which
// the registry names (`Deps.cause`), is signed in its request and kept in
// the payload the log commits to, `$cause`, readable in the entry's form;
// and the notary refuses a payload whose `$cause` restates the signed
// request's otherwise. Run by `cella test slice db`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { fixture, signer } from '@cella/org-sign'
import { write, type Deps } from '../src/index.ts'

const db = new pg.Client()
const scope = 'cause.example'
const ada = 'ada@cause.example'
const as = (cause?: number): Deps => ({ db, actor: ada, sign: signer(scope, ada, fixture(ada, 'laptop')), cause })
const profile = (name: string) => ({
  op: 'person:person:profile' as const,
  request: { person: ada, name },
  state: async (tx: { query: (text: string, values?: unknown[]) => Promise<unknown> }) => {
    await tx.query('UPDATE person.person SET name = $2 WHERE address = $1', [ada, name])
    return null
  },
  payload: () => ({ person: ada, fields: ['name'] }),
})

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Ada')`, [ada])
  await db.query(`INSERT INTO person.device (key, alg, address, label, enrolled) VALUES (decode($1, 'hex'), 'ed25519', $2, 'laptop', '2025-01-01')`, [(await fixture(ada, 'laptop')).key, ada])
  const root = (await db.query<{ id: string }>('SELECT circle.assembly() AS id')).rows[0].id
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('cause-keeper', $1, 'Keeper')`, [root])
  await db.query(`INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES ('cause-keeper', $1, 'keep-profile', 'm-test/profile', '2025-01-01')`, [root])
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ($1, $2, 'cause-keeper')`, [root, ada])
})

after(async () => {
  await db.end()
})

test("a plugin's write keeps the entry it follows in what the log commits to", async () => {
  const host = await write(as(), profile('Ada Lovelace'))
  assert.equal(host.state, 'settled', (host as { reason?: string }).reason)
  const n = (host as { entry: number }).entry
  const caused = await write(as(n), profile('Ada King'))
  assert.equal(caused.state, 'settled', (caused as { reason?: string }).reason)
  const form = async (entry: number) => (await db.query<{ form: Record<string, unknown> }>('SELECT form FROM cella.log WHERE n = $1', [entry])).rows[0].form
  assert.equal((await form((caused as { entry: number }).entry)).$cause, n)
  assert.equal((await form(n)).$cause, undefined, "a person's own write names no cause")
})

// Submits a profile write signed for `request`, logging `payload`, past
// `write`, which would refuse it first: what the notary itself says.
async function submitted(request: Record<string, unknown>, payload: Record<string, unknown>): Promise<void> {
  const sign = signer(scope, ada, fixture(ada, 'laptop'))
  const proof = await sign('person:person:profile', request as never)
  await db.query('BEGIN')
  try {
    await db.query(`SELECT set_config('cella.actor', $1, true), set_config('cella.writing', 'on', true)`, [ada])
    await db.query(`SELECT cella.begin($1, $2, decode($3, 'hex'))`, ['person:person:profile', ada, proof.device])
    await db.query('SELECT verdict FROM cella.submit($1, $2, $3, $4)', ['person:person:profile', payload, ada, { request, ...proof }])
  } finally {
    await db.query('ROLLBACK')
  }
}

test('the notary refuses a payload whose $cause is not the one its device signed, or names one it did not sign', async () => {
  await assert.rejects(submitted({ person: ada, name: 'Ada', $cause: 3 }, { person: ada, fields: [], $cause: 4 }), /the payload's \$cause is not what the member signed/)
  await assert.rejects(submitted({ person: ada, name: 'Ada' }, { person: ada, fields: [], $cause: 4 }), /the payload's \$cause is not what the member signed/)
})

test('the notary refuses a $cause of the wrong shape, or anywhere but the top of the payload', async () => {
  await assert.rejects(submitted({ person: ada, name: 'Ada', $cause: '3' }, { person: ada, fields: [], $cause: '3' }), /\$cause: names the entry a write follows, a whole number/)
  await assert.rejects(submitted({ person: ada, name: 'Ada', $cause: -3 }, { person: ada, fields: [], $cause: -3 }), /a whole number/)
  await assert.rejects(submitted({ person: ada, name: 'Ada' }, { person: ada, fields: [], values: { $cause: 3, name: 'x' } }), /at the payload's top level alone/)
})

test("the notary refuses an effect whose payload names a $cause, which no request signs", async () => {
  const sign = signer(scope, ada, fixture(ada, 'laptop'))
  const request = { person: ada, name: 'Ada' }
  const proof = await sign('person:person:profile', request as never)
  await db.query('BEGIN')
  try {
    await db.query(`SELECT set_config('cella.actor', $1, true), set_config('cella.writing', 'on', true)`, [ada])
    await db.query(`SELECT cella.begin($1, $2, decode($3, 'hex'))`, ['person:person:profile', ada, proof.device])
    const { rows } = await db.query<{ verdict: string }>('SELECT verdict FROM cella.submit($1, $2, $3, $4)', ['person:person:profile', { person: ada, fields: [] }, ada, { request, ...proof }])
    await assert.rejects(
      db.query('SELECT verdict FROM cella.follow($1, $2, $3)', ['person:person:profile', { person: ada, fields: [], $cause: 1 }, Number(rows[0].verdict)]),
      /is an effect, whose payload names no \$cause/,
    )
  } finally {
    await db.query('ROLLBACK')
  }
})
