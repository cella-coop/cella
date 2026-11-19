// A personal body, end to end on a seeded Lanterne: a contact's body,
// registered personal inside the write as its slice's `cella.personal`
// row registers it, is saved by Camille through the contact feat's own
// handler. The record holds the snapshot, the vault seals it under the
// contact, and the entry the log keeps carries its commitment alone, no
// byte of the snapshot in its payload; the save's fold, given the
// entry, keeps the commitment and leaves the body null. A body not
// registered is saved as written, its entry carrying the snapshot in hex,
// which its fold sets the body to. Every write is rolled back, so the
// scenario's log is Lanterne's as seeded. Run by `cella test e2e
// personal-body`.
// covers: core contact

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Borrow, Db, Deps } from '@cella/org-db'
import { createDoc, edits } from '@cella/org-body/models'
import { saveBody } from '@cella/org-contact/api'
import { sign } from './lanterne.ts'

const su = new pg.Client()
const camille = 'camille@lanterne.example'
const contact = 'velo'

before(async () => {
  await su.connect()
})

after(async () => {
  await su.end()
})

const note = (text: string) => {
  const doc = createDoc()
  edits.paste(doc, undefined, 0, [{ type: 'paragraph', runs: [{ text }], children: [] }])
  doc.commit()
  return doc.export({ mode: 'snapshot' })
}

// What a save left before its transaction rolled back: the entry the log
// keeps, the vault's secrets for the body, the body the record holds and
// the body the save's fold writes from the entry.
type Left = { payload: Record<string, unknown>; sealed: { subject: string; class: string }[]; held: string | null; folded: string | null }

// Camille's save of the contact's body, its contact's body registered
// personal first where `personal`, read and rolled back.
async function saved(personal: boolean, snapshot: Uint8Array): Promise<Left> {
  let left: Left | undefined
  const rolled: Borrow = async (fn) => {
    await su.query('BEGIN')
    try {
      if (personal) {
        await su.query(`INSERT INTO cella.personal (schema, tab, col, class, subject, owner) VALUES ('contact', 'contact', 'body', 'contact', 'id', 'contact')`)
      }
      const out = await fn(su)
      await su.query('RESET ROLE')
      const { rows } = await su.query<{ n: string; payload: Record<string, unknown> }>(
        `SELECT n::text, form AS payload FROM cella.log WHERE op = 'contact:body:save' ORDER BY n DESC LIMIT 1`,
      )
      const sealed = await su.query<{ subject: string; class: string }>(
        `SELECT subject, class FROM vault.secret WHERE field = 'contact.contact.body'`,
      )
      const held = await su.query<{ held: string | null }>(`SELECT encode(body, 'hex') AS held FROM contact.contact WHERE id = $1`, [contact])
      const folded = await su.query<{ folded: string | null }>(
        `SELECT encode(cella.body_folded('contact.contact', 'id', $1, $2::bigint, $3::jsonb -> 'snapshot'), 'hex') AS folded`,
        [contact, rows[0].n, JSON.stringify(rows[0].payload)],
      )
      left = { payload: rows[0].payload, sealed: sealed.rows, held: held.rows[0].held, folded: folded.rows[0].folded }
      return out
    } finally {
      await su.query('ROLLBACK')
    }
  }
  const deps: Deps = { db: su as Db, borrow: rolled, actor: camille, sign: sign(camille) }
  const { rows } = await su.query<{ base: string }>(`SELECT coalesce(encode(sha256(body), 'hex'), '') AS base FROM contact.contact WHERE id = $1`, [contact])
  const out = await saveBody({ contact, snapshot, base: rows[0].base, contributors: [camille] }, deps)
  assert.equal(out.state, 'settled', `Camille saved ${contact}'s body: ${JSON.stringify(out)}`)
  assert.ok(left, 'the save was read before it rolled back')
  return left
}

const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex')

test('a personal body is sealed in the vault under whom its record is about, and its entry keeps its commitment alone', async () => {
  const snapshot = note('Asked us not to call before ten')
  const { payload, sealed, held, folded } = await saved(true, snapshot)
  assert.equal(held, hex(snapshot), 'the record holds the snapshot')
  assert.deepEqual(sealed, [{ subject: contact, class: 'contact' }], 'the vault seals it under the contact')
  const logged = payload.snapshot as Record<string, unknown>
  assert.deepEqual(Object.keys(logged), ['$commit'], 'the entry keeps the snapshot as its commitment')
  assert.match(String(logged.$commit), /^[0-9a-f]{64}$/)
  const text = JSON.stringify(payload)
  assert.ok(!text.includes(hex(snapshot)) && !text.includes('Asked us not to call'), 'no byte of the body is in the entry')
  assert.equal(folded, null, 'its fold leaves the body null')
})

test('a body not registered personal enters the log as written, and its fold sets it', async () => {
  const snapshot = note('Prefers proofs by post')
  const { payload, sealed, held, folded } = await saved(false, snapshot)
  assert.equal(payload.snapshot, hex(snapshot), 'the entry keeps the snapshot in hex')
  assert.deepEqual(sealed, [], 'the vault keeps none of it')
  assert.equal(held, hex(snapshot))
  assert.equal(folded, hex(snapshot), 'its fold sets the body to it')
})
