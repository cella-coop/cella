// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding only the app's core, in a transaction rolled back
// after, from no blob: the log folded by blob's SQL folds and replayed by
// its evolve gives the same blobs, attachments and commitments, row for
// row, a host's stores read by blob's own keys, an erasure taking a
// personal blob's commitments; evolve refuses a blob breaking what
// `blob.blob` holds and a blob or an attachment made twice, as the
// table's checks and keys refuse them; a blob breaking them is refused
// before it is stored, in words that say what would fix it; and replay
// starts from the blobs and attachments the founding carried. Run by
// `cella test slice blob`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { breaks, event, replay, versions, type Entry, type Stores } from '../shared/models/index.ts'

const db = new pg.Client()
const camille = 'camille@evolved.example'
const sofia = 'sofia@evolved.example'
const sacha = 'sacha@evolved.example'
// BLAKE3("abc"), which `blob.fold_storing` checks the bytes against.
const abcHash = '6437b3ac38465133ffb63b75273a8db548c558465d79db03fd359c6cd5bd9d85'
const commitment = (c: string) => ({ $commit: c.repeat(64) })

const entry = (n: number, op: string, payload: Record<string, unknown>, actor = camille): Entry => ({ n, op, actor, date: '2041-02-03', payload, v: versions })

// A host's write storing a blob, which no feat of the test's tree is: the
// store is its whole payload, as file's upload hands it on.
const hosted = 'host:thing:store'
const stores: Stores = (e) => (e.op === hosted ? e.payload : null)

const own = (n: number, blob: string) =>
  entry(n, hosted, { blob, class: 'none', subject: null, type: 'text/plain', size: 3, hash: abcHash, name: 'statutes.txt', bytes: 'YWJj' })
const receipt = (n: number, blob: string) =>
  entry(n, hosted, { blob, class: 'expense-receipt', subject: sofia, type: 'image/png', size: 3, hash: commitment('a'), name: commitment('b') }, sofia)
const attach = (n: number, blob: string, attachment: string, subject: string, c: string) =>
  entry(n, 'blob:attachment:attach', {
    blob, attachment, record: `members/${subject}`, circle: 'ci-9001',
    class: 'profile', subject, type: 'application/pdf', size: 3, hash: commitment(c), name: commitment(c === 'c' ? 'd' : 'f'),
  })

// The fixture log: the coop's own statutes and Sofia's receipt stored by
// a host's writes, Camille's and Sacha's records attached to their member
// records, Sacha's profile erased, and another feat's entry, which stores
// no blob.
const log = (): Entry[] => [
  own(1, 'bl-9101'),
  receipt(2, 'bl-9102'),
  attach(3, 'bl-9103', 'at-9101', camille, 'c'),
  attach(4, 'bl-9104', 'at-9102', sacha, 'e'),
  entry(5, 'person:person:erase', { $erasure: { subject: sacha, erased: ['profile'] } }),
  entry(6, 'task:task:create', { task: 't-1009', title: 'Not a blob' }),
]

// Folds each entry as `cella.fold_log` does: a host's store by
// `blob.fold_storing`, as its own fold calls it, an attach by its fold,
// then the entry's erasures.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    if (e.op === hosted) {
      await db.query('SELECT blob.fold_storing($1, $2, $3, $4)', [e.n, e.actor, e.date, e.payload])
    } else if (e.op === 'blob:attachment:attach') {
      await db.query('SELECT blob.fold_attach($1)', [e])
    }
    await db.query('SELECT cella.fold_erasures($1, $2)', [e.n, e.payload])
  }
}

// From no blob, no attachment and no commitment to one: what another
// slice test of blob's left is rolled back with the rest.
async function empty() {
  await db.query('DELETE FROM blob.attachment')
  await db.query('DELETE FROM blob.blob')
  await db.query(`DELETE FROM cella.commitment WHERE field LIKE 'blob.%'`)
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

test('a log folded by the SQL folds and replayed by evolve gives the same blobs, attachments and commitments, row for row', async () => {
  const state = replay(log(), stores)
  assert.deepEqual([...state.blobs.keys()], ['bl-9101', 'bl-9102', 'bl-9103', 'bl-9104'])
  assert.deepEqual([...state.attachments.values()].map((a) => [a.id, a.blob, a.record]), [
    ['at-9101', 'bl-9103', `members/${camille}`],
    ['at-9102', 'bl-9104', `members/${sacha}`],
  ])
  assert.deepEqual([state.blobs.get('bl-9101')?.name, state.blobs.get('bl-9101')?.bytes], ['statutes.txt', '616263'])
  assert.deepEqual(state.blobs.get('bl-9103')?.name, { commitment: 'd'.repeat(64), n: 3 })
  // Sacha's erasure took the commitments to their record's name and bytes.
  assert.deepEqual(state.blobs.get('bl-9104')?.name, { commitment: null, n: 4 })
  assert.deepEqual(await against(db, state), [])
})

test('replay equality names a blob the log stores that the fold left out', async () => {
  const state = replay([...log(), own(7, 'bl-9105')], stores)
  assert.match((await against(db, state)).join('\n'), /^blob bl-9105: evolved .*, folded nothing$/m)
})

test('evolve refuses what blob.blob and blob.attachment refuse: a blob broken, a blob or an attachment made twice', () => {
  const broken = (payload: Record<string, unknown>) => entry(7, hosted, { ...own(7, 'bl-9105').payload, ...payload })
  assert.throws(() => replay([...log(), broken({ type: 'PDF' })], stores), /entry 7 stores bl-9105 of the type "PDF", no media type/)
  assert.throws(() => replay([...log(), broken({ size: 4 })], stores), /entry 7 stores bl-9105 of 4 bytes, holding 3/)
  assert.throws(() => replay([...log(), broken({ bytes: undefined })], stores), /entry 7 stores bl-9105, the coop's own, without its bytes/)
  assert.throws(() => replay([...log(), own(7, 'bl-9101')], stores), /entry 7 stores bl-9101, which is already there/)
  assert.throws(() => replay([...log(), attach(7, 'bl-9105', 'at-9101', sofia, 'g')], stores), /entry 7 attaches at-9101, which is already there/)
})

test('a blob breaking what blob.blob holds is refused before it is stored, in words that say what would fix it', () => {
  const made = (payload: Record<string, unknown>) => {
    const e = event(entry(0, hosted, { ...own(0, 'bl-9105').payload, ...payload }), stores)
    assert.ok(e && e.type === 'hosted')
    return breaks(e.blob)
  }
  assert.equal(made({}), null)
  assert.match(made({ name: '' }) ?? '', /^a file has a name: upload it with one$/)
  assert.match(made({ type: 'PDF' }) ?? '', /^a file is of a media type/)
  assert.match(made({ size: 0, bytes: '' }) ?? '', /^a file holds something, and at most 10 MiB/)
  assert.match(made({ bytes: undefined }) ?? '', /^the coop's own file keeps its bytes in the log/)
})

test('replay starts from the blobs and attachments the founding carried', async () => {
  // The founding carries each part's rows, a personal value as its
  // commitment and bytes as `\x…` (`cella.carry`).
  const shared = { id: 'bl-0042', class: 'none', subject: null, name: 'statutes.txt', type: 'text/plain', size: 3, bytes: '\\x616263', uploader: camille, uploaded: '2040-12-01' }
  const record = {
    id: 'bl-0043', class: 'profile', subject: sacha, name: commitment('1'), type: 'application/pdf', size: 3, bytes: commitment('2'),
    uploader: sacha, uploaded: '2040-12-02',
  }
  const tie = { id: 'at-0042', circle: 'ci-9001', record: `members/${sacha}`, blob: 'bl-0043' }
  const founding = entry(1, 'membership-motion:scope:found', {
    carried: { tables: [{ table: 'blob.shared', rows: [shared] }, { table: 'blob.record', rows: [record] }, { table: 'blob.attachment', rows: [tie] }] },
  })
  const logged = [founding, receipt(2, 'bl-0044')]
  const state = replay(logged, stores)
  assert.deepEqual([...state.blobs.keys()], ['bl-0042', 'bl-0043', 'bl-0044'])
  assert.deepEqual(state.blobs.get('bl-0042')?.bytes, '616263')
  assert.deepEqual(state.blobs.get('bl-0043')?.bytes, { commitment: '2'.repeat(64), n: 1 })
  assert.deepEqual(state.attachments.get('at-0042'), tie)
  // The same log folded as `cella.fold_log` does: the founding's carried
  // rows, then each of blob's entries by its fold.
  await db.query('SAVEPOINT carried')
  await empty()
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...(founding.payload.carried as object), sequences: {} }])
  await fold(logged.slice(1))
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
