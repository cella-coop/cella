import { literal, numbered, type Content, type Db, type Read } from '@cella/org-db'
import { kinds, type File } from '../../../shared/models/file.ts'

// A file's blob, read by `blob.held` for each file its reader reads under
// file's row-level policy, and so behind the file's own read.
const held = `LEFT JOIN LATERAL (SELECT blob.held(f.blob) AS h) b ON true`
const shown = `b.h ->> 'name' AS name, b.h ->> 'type' AS type, (b.h ->> 'size')::integer AS size, b.h ->> 'hash' AS hash, f.uploader,
  b.h ->> 'uploaded' AS uploaded`
const columns = `f.id, f.blob, f.class, f.subject, ${shown}`

// Every file the coop keeps as the collection lists them, the latest
// first, without its bytes: its class in words, as its chip shows it, and
// as it is under `retention`.
export const listing: Read = {
  sql: `SELECT f.id, f.blob, CASE f.class ${Object.entries(kinds).map(([c, kind]) => `WHEN ${literal(c)} THEN ${literal(kind)}`).join(' ')} END AS class,
          f.class AS retention, f.subject, ${shown}, f.circle
        FROM file.file f ${held}`,
  order: `uploaded DESC, ${numbered('id', 'DESC')}`,
}

// Every file the coop keeps, the latest first, without its bytes.
export async function files(db: Db): Promise<File[]> {
  const { rows } = await db.query<File>(`SELECT ${columns} FROM file.file f ${held} ORDER BY b.h ->> 'uploaded' DESC, ${numbered('f.id', 'DESC')}`)
  return rows
}

// The files of the ids it reads, in their order.
export async function file(db: Db, ids: readonly string[]): Promise<File[]> {
  const { rows } = await db.query<File>(`SELECT ${columns} FROM file.file f ${held} WHERE f.id = ANY($1::text[])`, [ids])
  const by = new Map(rows.map((r) => [r.id, r]))
  return ids.flatMap((id) => by.get(id) ?? [])
}

// A file's bytes, its blob's by `blob.content`, for a file its reader
// reads, and whether `file.opens` opens them to the acting member; none
// once erased.
export async function content(db: Db, id: string, actor: string | null): Promise<Content | null> {
  const { rows } = await db.query<{ name: string; type: string; bytes: Uint8Array; open: boolean }>(
    `SELECT b.h ->> 'name' AS name, b.h ->> 'type' AS type, c.bytes, file.opens(f.id, $2) AS open
     FROM file.file f ${held}, LATERAL (SELECT blob.content(f.blob) AS bytes) c
     WHERE f.id = $1 AND c.bytes IS NOT NULL`,
    [id, actor],
  )
  const r = rows[0]
  return r ? { name: r.name, type: r.type, bytes: new Uint8Array(r.bytes), open: r.open } : null
}
