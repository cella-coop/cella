import { createHash } from 'node:crypto'
import type { Db } from '@cella/org-db'
import type { Evolved } from '../../../shared/models/evolve.ts'
import { parts } from '@cella/org-blob/models'

// Each personal field of a file's blob's parts the fold commits to.
const fields = Object.values(parts).filter((p) => p !== 'shared').flatMap((p) => [`blob.${p}.name`, `blob.${p}.bytes`])

// Bytes as the comparison reads them: the md5 of the bytes, in hex, as
// the fold's read gives them, so a difference names no file whole.
const md5 = (hex: string) => createHash('md5').update(Buffer.from(hex, 'hex')).digest('hex')

// A file as the fold writes it, with its blob's columns: every column but
// its hash, its circle and its body, its bytes by their md5; a personal file's name `redacted`
// where a commitment stands and its bytes null.
const written = (f: Evolved) => ({
  ...f,
  name: typeof f.name === 'string' ? f.name : 'redacted',
  bytes: typeof f.bytes === 'string' ? md5(f.bytes) : null,
})

// A personal file's commitments evolve holds, each by its field, subject,
// entry and commitment.
const commitments = (f: Evolved): string[] => {
  if (f.class === 'none') {
    return []
  }
  const part = parts[f.class]
  return [['name', f.name], ['bytes', f.bytes]].flatMap(([col, c]) =>
    c && typeof c === 'object' && c.commitment ? [`blob.${part}.${col} ${f.subject} ${c.n} ${c.commitment}`] : [],
  )
}

// The commitments compared are those of the classes and subjects files
// hold: a blob attached to a record, no file's, is blob's to compare.
//
// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
// files `db`, a folded scope, holds differ from `state`, evolved from its
// log: a file on one side alone or one whose row is unlike its other, and
// a commitment to a personal file's name or bytes the fold applied that
// evolve does not hold, or one evolve holds that the fold did not apply,
// an erasure taking it from both.
export async function against(db: Db, state: Map<string, Evolved>): Promise<string[]> {
  const { rows } = await db.query<Record<string, unknown> & { id: string }>(
    `SELECT f.id, f.blob, f.class, f.subject, b.name, b.type, b.size, md5(b.bytes) AS bytes, f.uploader, to_char(b.uploaded, 'YYYY-MM-DD') AS uploaded
     FROM file.file f JOIN blob.blob b ON b.id = f.blob ORDER BY f.id`,
  )
  const held = new Map(rows.map((r) => [r.id, r]))
  const differ: string[] = []
  for (const f of state.values()) {
    const keys = Object.keys(written(f)).sort()
    const want = JSON.stringify(written(f), keys)
    const row = held.get(f.id)
    const got = row ? JSON.stringify(row, keys) : 'nothing'
    if (want !== got) {
      differ.push(`file ${f.id}: evolved ${want}, folded ${got}`)
    }
  }
  for (const id of held.keys()) {
    if (!state.has(id)) {
      differ.push(`file ${id}: folded, and evolved from no entry`)
    }
  }
  const made = new Set([...state.values()].flatMap(commitments))
  const { rows: applied } = await db.query<{ c: string }>(
    `SELECT c.field || ' ' || c.subject || ' ' || c.n || ' ' || encode(c.commitment, 'hex') AS c FROM cella.commitment c
     WHERE c.field = ANY($1) AND EXISTS (
       SELECT FROM file.file f
       WHERE f.subject = c.subject
         AND split_part(c.field, '.', 2) = CASE f.class WHEN 'expense-receipt' THEN 'receipt' WHEN 'payroll' THEN 'contract' WHEN 'profile' THEN 'record' END)`,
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
