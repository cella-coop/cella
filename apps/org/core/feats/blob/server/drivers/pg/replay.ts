import { createHash } from 'node:crypto'
import type { Db } from '@cella/org-db'
import { parts } from '../../../shared/models/blob.ts'
import type { BlobRow, Evolved } from '../../../shared/models/evolve.ts'

// Each personal field of the blob's parts the fold commits to.
const fields = Object.values(parts).filter((p) => p !== 'shared').flatMap((p) => [`blob.${p}.name`, `blob.${p}.bytes`])

// Bytes as the comparison reads them: the md5 of the bytes, in hex, as
// the fold's read gives them, so a difference names no blob whole.
const md5 = (hex: string) => createHash('md5').update(Buffer.from(hex, 'hex')).digest('hex')

// A blob as the fold writes it: every column but its hash, its bytes by
// their md5; a personal blob's name `redacted` where a commitment stands
// and its bytes null.
const written = (b: BlobRow) => ({
  ...b,
  name: typeof b.name === 'string' ? b.name : 'redacted',
  bytes: typeof b.bytes === 'string' ? md5(b.bytes) : null,
})

// A personal blob's commitments evolve holds, each by its field, subject,
// entry and commitment.
const commitments = (b: BlobRow): string[] => {
  if (b.class === 'none') {
    return []
  }
  const part = parts[b.class]
  return [['name', b.name], ['bytes', b.bytes]].flatMap(([col, c]) =>
    c && typeof c === 'object' && c.commitment ? [`blob.${part}.${col} ${b.subject} ${c.n} ${c.commitment}`] : [],
  )
}

// Each way the rows of one table, by id, differ from those evolved: a row
// on one side alone or one unlike its other, compared key by key.
const differs = (what: string, evolved: Map<string, Record<string, unknown>>, held: Map<string, Record<string, unknown>>): string[] => {
  const differ: string[] = []
  for (const [id, r] of evolved) {
    const keys = Object.keys(r).sort()
    const want = JSON.stringify(r, keys)
    const got = held.has(id) ? JSON.stringify(held.get(id), keys) : 'nothing'
    if (want !== got) {
      differ.push(`${what} ${id}: evolved ${want}, folded ${got}`)
    }
  }
  for (const id of held.keys()) {
    if (!evolved.has(id)) {
      differ.push(`${what} ${id}: folded, and evolved from no entry`)
    }
  }
  return differ
}

// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
// blobs and attachments `db`, a folded scope, holds differ from `state`,
// evolved from its log: a blob or an attachment on one side alone or one
// whose row is unlike its other, every column of `blob.blob` but its hash,
// and every column of `blob.attachment`; and a commitment to a personal
// blob's name or bytes the fold applied that evolve does not hold, or one
// evolve holds that the fold did not apply, an erasure taking it from
// both.
export async function against(db: Db, state: Evolved): Promise<string[]> {
  const blobs = await db.query<Record<string, unknown> & { id: string }>(
    `SELECT id, class, subject, name, type, size, md5(bytes) AS bytes, uploader, to_char(uploaded, 'YYYY-MM-DD') AS uploaded
     FROM blob.blob ORDER BY id`,
  )
  const attachments = await db.query<Record<string, unknown> & { id: string }>('SELECT id, circle, record, blob FROM blob.attachment ORDER BY id')
  const differ = [
    ...differs('blob', new Map([...state.blobs].map(([id, b]) => [id, written(b)])), new Map(blobs.rows.map((r) => [r.id, r]))),
    ...differs('attachment', new Map([...state.attachments].map(([id, a]) => [id, { ...a }])), new Map(attachments.rows.map((r) => [r.id, r]))),
  ]
  const made = new Set([...state.blobs.values()].flatMap(commitments))
  const { rows: applied } = await db.query<{ c: string }>(
    `SELECT c.field || ' ' || c.subject || ' ' || c.n || ' ' || encode(c.commitment, 'hex') AS c FROM cella.commitment c WHERE c.field = ANY($1)`,
    [fields],
  )
  const folded = new Set(applied.map((r) => r.c))
  for (const c of folded) {
    if (!made.has(c)) {
      differ.push(`commitment ${c}: folded, and evolved from no entry`)
    }
  }
  for (const c of made) {
    if (!folded.has(c)) {
      differ.push(`commitment ${c}: evolved, and not folded`)
    }
  }
  return differ
}
