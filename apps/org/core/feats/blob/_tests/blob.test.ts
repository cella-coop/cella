// Blob alone, on a database holding only the app's core: a blob is named
// by BLAKE3's reference vector for its bytes; it never changes, but by
// the notary's redaction, and holds what its size says, at most 10 MiB;
// each class sits in its own part; what `blob.stored` refuses; the app
// role reads no blob or attachment directly, only through `blob.held`,
// `blob.content` and `blob.attachments`; and how a stored blob and an
// attachment fold. Run by `cella test slice blob`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { attaching, attachments, content, held, storing } from '../server/api/index.ts'

const db = new pg.Client()

// Who reads, on the app's role as the server connects, which holds no
// select on `blob.blob` or `blob.attachment` at all: it reads either
// only through the three functions that run as their owner.
const app = new pg.Client({ user: 'cella_app' })

const camille = 'camille@test.example'
const sofia = 'sofia@test.example'
const sacha = 'sacha@folded.example'
const abc = new TextEncoder().encode('abc')
// BLAKE3("abc"), the reference vector anyone can compute again.
const abcHash = '6437b3ac38465133ffb63b75273a8db548c558465d79db03fd359c6cd5bd9d85'
const commitment = (c: string) => ({ $commit: c.repeat(64) })

const one = async <R>(sql: string, values: unknown[] = []) => (await db.query(sql, values)).rows[0] as R

const refused = async (run: () => Promise<unknown>, says: RegExp) => {
  await db.query('BEGIN')
  try {
    await assert.rejects(run(), (e: Error) => {
      assert.match(e.message, says)
      return true
    })
  } finally {
    await db.query('ROLLBACK')
  }
}

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-10-24'`)
})

after(async () => {
  await app.end()
  await db.end()
})

test('a blob is named by BLAKE3\'s reference vector for its bytes', async () => {
  const stored = await storing(db, { class: 'none', subject: null, name: 'statutes.txt', type: 'text/plain', bytes: abc }, camille)
  assert.equal(stored.hash, abcHash)
  assert.equal(stored.blob, 'bl-0001')
  assert.deepEqual({ class: stored.class, subject: stored.subject, size: stored.size }, { class: 'none', subject: null, size: 3 })
  assert.deepEqual(
    await one(`SELECT name, type, uploader, to_char(uploaded, 'YYYY-MM-DD') AS uploaded FROM blob.blob WHERE id = $1`, [stored.blob]),
    { name: 'statutes.txt', type: 'text/plain', uploader: camille, uploaded: '2026-10-24' },
  )
})

test('a blob never changes, but by the notary\'s redaction, and holds what its size says, at most 10 MiB', async () => {
  const { blob: id } = await storing(db, { class: 'expense-receipt', subject: sofia, name: 'ticket.png', type: 'image/png', bytes: abc }, sofia)
  await refused(() => db.query(`UPDATE blob.blob SET name = 'other.png' WHERE id = $1`, [id]), new RegExp(`${id} never changes once uploaded`))
  const insert = (bid: string, size: number, bytes: Uint8Array | null) =>
    db.query(`INSERT INTO blob.blob (id, class, name, type, size, bytes, uploader, uploaded) VALUES ($1, 'none', 'x', 'text/plain', $2, $3, $4, '2026-10-24')`, [bid, size, bytes, camille])
  await refused(() => insert('bl-9801', 10 * 1024 * 1024 + 1, null), /blob_size_check/)
  await refused(() => insert('bl-9802', 4, abc), /blob_check1/)
  await refused(
    () => db.query(`INSERT INTO blob.blob (id, class, name, type, size, uploader, uploaded) VALUES ('bl-9803', 'payroll', 'x', 'text/plain', 1, $1, '2026-10-24')`, [camille]),
    /blob_check\b/,
  )
  await db.query(`SET cella.fold_redacting = on`)
  await db.query(`SELECT cella.redact($1, 'expense-receipt')`, [sofia])
  await db.query(`SET cella.fold_redacting = off`)
  assert.deepEqual(await one(`SELECT name, bytes, hash FROM blob.blob WHERE id = $1`, [id]), { name: 'redacted', bytes: null, hash: null })
})

test('each class sits in its own part', async () => {
  await storing(db, { class: 'payroll', subject: camille, name: 'contrat.pdf', type: 'application/pdf', bytes: abc }, camille)
  await storing(db, { class: 'profile', subject: camille, name: 'profil.pdf', type: 'application/pdf', bytes: abc }, camille)
  const { rows } = await db.query<{ part: string }>(`SELECT DISTINCT tableoid::regclass::text AS part FROM blob.blob`)
  assert.deepEqual(rows.map((r) => r.part).sort(), ['blob.contract', 'blob.receipt', 'blob.record', 'blob.shared'])
})

test('blob.stored says why a blob is not the one a write stored', async () => {
  await db.query('BEGIN')
  try {
    const stored = async (id: string, cls: string, subject: string | null) =>
      (await db.query<{ r: string | null }>('SELECT blob.stored($1, $2, $3) AS r', [id, cls, subject])).rows[0].r
    assert.match((await stored('bl-0009', 'none', null)) ?? '', /no blob bl-0009/)
    // Outside a write, no one is acting, so no blob was uploaded by it.
    assert.match((await stored('bl-0001', 'none', null)) ?? '', /bl-0001 was not uploaded by this write/)
  } finally {
    await db.query('ROLLBACK')
  }
})

test('as the app role, no blob or attachment is read directly, only through blob.held, blob.content and blob.attachments', async () => {
  await app.connect()
  // A worker's kind plugs the attachments socket, as employment's SQL
  // plugs it, which blob's rules read before an attach writes.
  await db.query(`INSERT INTO blob.socket (kind, class, owner) VALUES ('workers', 'payroll', 'employment')`)
  const attached = await attaching(db, 'workers/ines@lanterne.coop', 'ci-0001', { class: 'payroll', subject: sofia, name: 'contrat.pdf', type: 'application/pdf', bytes: abc }, camille)
  await assert.rejects(app.query('SELECT * FROM blob.blob'), /permission denied for table blob/)
  await assert.rejects(app.query('SELECT * FROM blob.attachment'), /permission denied for table attachment/)
  const h = await held(app, attached.blob)
  assert.equal(h?.name, 'contrat.pdf')
  assert.equal(h?.attachment, attached.attachment)
  assert.equal(h?.record, 'workers/ines@lanterne.coop')
  const c = await content(app, attached.blob)
  assert.deepEqual(c && new Uint8Array(c.bytes), abc)
  const list = await attachments(app, attached.record)
  assert.equal(list.length, 1)
  assert.equal(list[0].id, attached.attachment)
  assert.equal(list[0].blob, attached.blob)
})

test('a stored blob folds with its name and bytes, uploaded by the entry\'s actor on its day, and refuses bytes that hash to another', async () => {
  const stored = { blob: 'bl-9001', class: 'none', subject: null, type: 'text/plain', size: 3, hash: abcHash, name: 'statutes.txt', bytes: 'YWJj' }
  await db.query(`SELECT blob.fold_storing(101, $1, '2041-02-03', $2)`, [sacha, stored])
  assert.deepEqual(
    await one(`SELECT class, subject, name, type, size, encode(bytes, 'escape') AS bytes, encode(hash, 'hex') AS hash, uploader, to_char(uploaded, 'YYYY-MM-DD') AS uploaded
               FROM blob.blob WHERE id = 'bl-9001'`),
    { class: 'none', subject: null, name: 'statutes.txt', type: 'text/plain', size: 3, bytes: 'abc', hash: abcHash, uploader: sacha, uploaded: '2041-02-03' },
  )
  await assert.rejects(
    db.query(`SELECT blob.fold_storing(102, $1, '2041-02-03', $2)`, [sacha, { ...stored, blob: 'bl-9002', bytes: 'YWJk' }]),
    new RegExp(`blob: entry 102 stores bl-9002 hashing to ${abcHash}, but its bytes hash to `),
  )
})

test('a personal blob folds in its class\'s part, its name redacted and its bytes null, both as their commitments', async () => {
  await db.query(`SELECT blob.fold_storing(103, $1, '2041-02-03', $2)`, [
    sacha,
    { blob: 'bl-9003', class: 'profile', subject: sacha, type: 'application/pdf', size: 3, hash: commitment('a'), name: commitment('b') },
  ])
  assert.deepEqual(await one(`SELECT name, size, bytes, hash, subject FROM blob.record WHERE id = 'bl-9003'`), { name: 'redacted', size: 3, bytes: null, hash: null, subject: sacha })
  assert.deepEqual((await db.query(`SELECT field FROM cella.commitment WHERE subject = $1 AND n = 103 ORDER BY field`, [sacha])).rows, [
    { field: 'blob.record.bytes' },
    { field: 'blob.record.name' },
  ])
})

test('an attachment folds the blob it stores, tied to its record in its circle', async () => {
  const attached = {
    blob: 'bl-9004', attachment: 'at-9001', record: 'workers/ines@lanterne.coop', circle: 'ci-9001',
    class: 'none', subject: null, type: 'text/plain', size: 3, hash: abcHash, name: 'statutes.txt', bytes: 'YWJj',
  }
  await db.query(`SELECT blob.fold_attaching(104, $1, '2041-02-03', $2)`, [sacha, attached])
  assert.deepEqual(await one(`SELECT circle, record, blob FROM blob.attachment WHERE id = 'at-9001'`), { circle: 'ci-9001', record: 'workers/ines@lanterne.coop', blob: 'bl-9004' })
  assert.equal((await one<{ id: string }>(`SELECT id FROM blob.blob WHERE id = 'bl-9004'`))?.id, 'bl-9004')
})
