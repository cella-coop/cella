// A personal body, end to end on a seeded Lanterne. The founding carries
// every contact's notes, the bodies the seed wrote, as their commitments:
// no byte of any is in the log, each sealed in the vault under its
// contact. A contact's body, registered personal by the contact feat's
// `cella.personal` row, is saved by Camille through the feat's own
// handler. The record holds the snapshot, the vault seals it under the
// contact, and the entry the log keeps carries its commitment alone, no
// byte of the snapshot in its payload; the save's fold, given the
// entry, keeps the commitment and leaves the body null. A body not
// registered, the contact's row dropped inside the write, is saved as
// written, its entry carrying the snapshot in hex,
// which its fold sets the body to. Then Margaux Roux, a person among the
// contacts, is erased by her right after her body's save: the body is
// redacted to null and reads as erased, its key and sealed snapshot gone,
// the save's entry kept and opening to `redacted`, the log verifying, and
// the save's fold with the erasure's after it leaves the same null body
// and no commitment; once erased, a save of her body is refused. One
// transaction holds one write, so the erasure after the save is carried
// out by `cella.vault_reerase`, a superuser's, which erases a class by the
// very steps the erasure's write takes (`erase_class`), its tombstone
// naming no receipt. Every write is rolled back, so the scenario's log is
// Lanterne's as seeded. Run by `cella test e2e personal-body`.
// covers: core contact

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Borrow, type Db, type Deps } from '@cella/org-db'
import { createDoc, edits } from '@cella/org-body/models'
import { saveBody as saving, slice } from '@cella/org-contact/api'
import { sign } from './lanterne.ts'

// Contact's body's save, called with one item, answering that write's outcome.
const saveBody = single(saving)

const su = new pg.Client()
const camille = 'camille@lanterne.example'
const contact = 'velo'
const margaux = 'halles-roux'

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

const unregister = `DELETE FROM cella.personal WHERE schema = 'contact' AND tab = 'contact' AND col = 'body'`
const field = 'contact.contact.body'

// What a save left before its transaction rolled back: the entry the log
// keeps, the vault's secrets it sealed for the body, the body the record
// holds and the body the save's fold writes from the entry.
type Left = { n: string; payload: Record<string, unknown>; sealed: { subject: string; class: string }[]; held: string | null; folded: string | null }

// Camille's save of a contact's body, personal as the contact feat
// registers it where `personal`, its registration dropped first where
// not, read and rolled back; `then`, given what the save left, runs
// after it in the same transaction, as the superuser.
async function saved(personal: boolean, snapshot: Uint8Array, record = contact, then?: (left: Left) => Promise<void>): Promise<Left> {
  let left: Left | undefined
  const rolled: Borrow = async (fn) => {
    await su.query('BEGIN')
    try {
      if (!personal) {
        await su.query(unregister)
      }
      const out = await fn(su)
      await su.query('RESET ROLE')
      const { rows } = await su.query<{ n: string; payload: Record<string, unknown> }>(
        `SELECT n::text, form AS payload FROM cella.log WHERE op = 'contact:body:save' ORDER BY n DESC LIMIT 1`,
      )
      const sealed = await su.query<{ subject: string; class: string }>(`SELECT subject, class FROM vault.secret WHERE field = $1 AND receipt = (SELECT receipt FROM cella.log WHERE n = $2::bigint)`, [field, rows[0].n])
      const held = await su.query<{ held: string | null }>(`SELECT encode(body, 'hex') AS held FROM contact.contact WHERE id = $1`, [record])
      const folded = await su.query<{ folded: string | null }>(
        `SELECT encode(cella.body_folded('contact.contact', 'id', $1, $2::bigint, $3::jsonb -> 'snapshot'), 'hex') AS folded`,
        [record, rows[0].n, JSON.stringify(rows[0].payload)],
      )
      // The probe's fold kept the commitment as a folded scope keeps it;
      // the source is no folded scope, so it is forgotten again.
      await su.query('DELETE FROM cella.commitment WHERE field = $1', [field])
      left = { n: rows[0].n, payload: rows[0].payload, sealed: sealed.rows, held: held.rows[0].held, folded: folded.rows[0].folded }
      await then?.(left)
      return out
    } finally {
      await su.query('ROLLBACK')
    }
  }
  const deps: Deps = { db: su as Db, borrow: rolled, actor: camille, sign: sign(camille) }
  const { rows } = await su.query<{ base: string }>(`SELECT coalesce(encode(sha256(body), 'hex'), '') AS base FROM contact.contact WHERE id = $1`, [record])
  const out = await saveBody({ contact: record, snapshot, base: rows[0].base, contributors: [camille] }, deps)
  assert.equal(out.state, 'settled', `Camille saved ${record}'s body: ${JSON.stringify(out)}`)
  assert.ok(left, 'the save was read before it rolled back')
  return left
}

const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex')

test('a freshly seeded Lanterne keeps no contact\'s notes in its log: the founding carries each as its commitment, sealed under the contact', async () => {
  const bodies = await su.query<{ id: string; body: string }>(`SELECT id, encode(body, 'hex') AS body FROM contact.contact WHERE body IS NOT NULL ORDER BY id`)
  assert.ok(bodies.rows.some((r) => r.id === margaux), 'the seed wrote Margaux Roux\'s notes, among others')
  const { rows } = await su.query<{ rows: { id: string; body: unknown }[] }>(
    `SELECT t -> 'rows' AS rows FROM cella.log, jsonb_array_elements(form -> 'carried' -> 'tables') t
     WHERE op = 'membership-motion:scope:found' AND t ->> 'table' = 'contact.contact'`,
  )
  const carried = new Map(rows[0].rows.map((r) => [r.id, r.body]))
  for (const { id, body } of bodies.rows) {
    const logged = carried.get(id) as Record<string, unknown>
    assert.deepEqual(Object.keys(logged), ['$commit'], `the founding carries ${id}'s notes as their commitment`)
    const held = await su.query(`SELECT 1 FROM cella.log WHERE strpos(form::text, $1) > 0`, [body])
    assert.equal(held.rowCount, 0, `no entry holds ${id}'s notes`)
    const sealed = await su.query(`SELECT 1 FROM vault.secret WHERE field = $1 AND subject = $2`, [field, id])
    assert.equal(sealed.rowCount, 1, `the vault seals ${id}'s notes under ${id}`)
  }
})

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

test('erasing a person erases her personal body: redacted and read as erased, its entry kept and opening to redacted, the log verifying, and its fold the same', async () => {
  const snapshot = note('Her daughter starts school in September')
  let seen: Record<string, unknown> = {}
  const { sealed } = await saved(true, snapshot, margaux, async ({ n, payload }) => {
    const one = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows[0] as R
    const opened = async () => (await one<{ o: { snapshot: unknown } }>('SELECT cella.opened($1::bigint) AS o', [n])).o.snapshot
    const before = await opened()
    const erasures = { erasures: [{ subject: margaux, class: 'contact', date: '2026-11-22', restricted: false }] }
    const done = (await one<{ d: string }>('SELECT cella.vault_reerase($1::jsonb)::text AS d', [JSON.stringify(erasures)])).d
    const row = async () =>
      one<{ body: string | null; erased: boolean; committed: string | null }>(
        `SELECT encode(body, 'hex') AS body, cella.body_erased('contact.contact', 'id', id) AS erased,
                cella.committed($2, id, encode(body, 'hex')) AS committed
         FROM contact.contact WHERE id = $1`,
        [margaux, field],
      )
    const source = await row()
    const page = (await slice.collections!.contacts.item!(su as Db, margaux)) as { snapshot: string | null; erased: boolean }
    // Her save's fold, then the erasure's, as `cella.fold_log` runs them.
    await one(`SELECT cella.body_folded('contact.contact', 'id', $1, $2::bigint, $3::jsonb -> 'snapshot')`, [margaux, n, JSON.stringify(payload)])
    await one(`SELECT cella.fold_erasures($1::bigint, $2::jsonb)`, [n, JSON.stringify({ erasure: { $erasure: { subject: margaux, erased: ['contact'], restricted: [] } } })])
    seen = {
      before,
      done,
      source,
      page: { snapshot: page.snapshot, erased: page.erased },
      keys: (await one<{ k: string }>(`SELECT count(*)::text AS k FROM vault.key WHERE subject = $1 AND class = 'contact'`, [margaux])).k,
      secrets: (await one<{ s: string }>(`SELECT count(*)::text AS s FROM vault.secret WHERE field = $1 AND subject = $2`, [field, margaux])).s,
      kept: (await one<{ form: unknown }>('SELECT form FROM cella.log WHERE n = $1::bigint', [n])).form,
      after: await opened(),
      verifies: (await one<{ v: boolean }>('SELECT cella.verify_log() AS v')).v,
      folded: await row(),
      commitments: (await one<{ c: string }>(`SELECT count(*)::text AS c FROM cella.commitment WHERE field = $1 AND subject = $2`, [field, margaux])).c,
    }
  })
  assert.deepEqual(sealed, [{ subject: margaux, class: 'contact' }], 'her body was sealed under her')
  assert.equal(seen.before, hex(snapshot), 'before the erasure, the entry opens to her body')
  assert.equal(seen.done, '1', 'her contact class is erased')
  assert.deepEqual(seen.source, { body: null, erased: true, committed: null }, 'her body is redacted to null, reads as erased, and keeps no commitment')
  assert.deepEqual(seen.page, { snapshot: null, erased: true }, 'her page reads her body as erased')
  assert.equal(seen.keys, '0', 'the key that sealed it is destroyed')
  assert.equal(seen.secrets, '0', 'and its sealed snapshot with it')
  assert.deepEqual(Object.keys((seen.kept as { snapshot: object }).snapshot), ['$commit'], 'the save\'s entry stays, its commitment kept')
  assert.equal(seen.after, 'redacted', 'and opens to nothing')
  assert.equal(seen.verifies, true, 'the log verifies')
  assert.deepEqual(seen.folded, seen.source, 'the save\'s fold and the erasure\'s after it leave the same erased body')
  assert.equal(seen.commitments, '0', 'and no commitment of it')
})

test('once a person is erased, a save of her personal body is refused: erasure wins', async () => {
  const rolled: Borrow = async (fn) => {
    await su.query('BEGIN')
    try {
      await su.query(`INSERT INTO vault.erased (subject, class, receipt, date, restricted) VALUES ($1, 'contact', NULL, '2026-11-22', false)`, [margaux])
      return await fn(su)
    } finally {
      await su.query('ROLLBACK')
    }
  }
  const { rows } = await su.query<{ base: string }>(`SELECT coalesce(encode(sha256(body), 'hex'), '') AS base FROM contact.contact WHERE id = $1`, [margaux])
  const out = await saveBody(
    { contact: margaux, snapshot: note('Written after her erasure'), base: rows[0].base, contributors: [camille] },
    { db: su as Db, borrow: rolled, actor: camille, sign: sign(camille) },
  )
  assert.equal(out.state, 'refused', JSON.stringify(out))
  assert.match(out.state === 'refused' ? out.reason : '', /the subject's contact data was erased on 2026-11-22: erasure wins/)
})
