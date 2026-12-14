import type { Db } from '@cella/org-db'
import type { Attachment, Class, Held } from '../../../shared/models/blob.ts'
import type { Blobs, Open } from '../../ports/index.ts'

// The Blobs port over `blob.blob` and `blob.attachment`, on a write's
// transaction. The app reads neither table, so the id and the BLAKE3 are
// taken before the row is written, the BLAKE3 by the database, as the
// column generated from the bytes computes it.
export const postgres: Open = (tx: Db): Blobs => ({
  async store(input, actor) {
    const bytes = Buffer.from(input.bytes)
    const { rows } = await tx.query<{ id: string; hash: string }>(
      `SELECT 'bl-' || to_char(nextval('blob.number'), 'FM9999999999999990000') AS id, encode(cella.digest($1::bytea), 'hex') AS hash`,
      [bytes],
    )
    await tx.query(
      `INSERT INTO blob.blob (id, class, subject, name, type, size, bytes, uploader, uploaded)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, cella.verdict_date())`,
      [rows[0].id, input.class, input.subject, input.name, input.type, bytes.length, bytes, actor],
    )
    return rows[0]
  },

  async attach(blob, record, circle) {
    const { rows } = await tx.query<{ id: string }>(
      `SELECT 'at-' || to_char(nextval('blob.attached'), 'FM9999999999999990000') AS id`,
    )
    await tx.query('INSERT INTO blob.attachment (id, circle, record, blob) VALUES ($1, $2, $3, $4)', [rows[0].id, circle, record, blob])
    return rows[0].id
  },

  async host(record) {
    const { rows } = await tx.query<{ h: { circle: string | null; subject: string | null } | null; class: Class | null }>(
      `SELECT cella.host('blob:attachment:attach', $1) AS h, (SELECT s.class FROM blob.socket s WHERE s.kind = split_part($1, '/', 1)) AS class`,
      [record],
    )
    const r = rows[0]
    return r?.h?.circle && r.class ? { circle: r.h.circle, class: r.class, subject: r.class === 'none' ? null : r.h.subject } : null
  },
})

// A blob's, or an attachment's blob's, particulars, by `blob.held`: asked
// only behind the read of the record holding it.
export async function held(db: Db, id: string): Promise<Held | null> {
  const { rows } = await db.query<{ held: Held | null }>('SELECT blob.held($1) AS held', [id])
  return rows[0]?.held ?? null
}

// A blob's, or an attachment's blob's, bytes, by `blob.content`; null once
// erased. Asked only behind the read of the record holding it.
export async function content(db: Db, id: string): Promise<{ name: string; type: string; bytes: Uint8Array } | null> {
  const { rows } = await db.query<{ held: Held | null; bytes: Uint8Array | null }>('SELECT blob.held($1) AS held, blob.content($1) AS bytes', [id])
  const r = rows[0]
  return r?.held && r.bytes ? { name: r.held.name, type: r.held.type, bytes: new Uint8Array(r.bytes) } : null
}

// A record's attachments, by its Ref, by `blob.attachments`: asked only
// once the record's own read passed for the viewer.
export async function attachments(db: Db, record: string): Promise<Attachment[]> {
  const { rows } = await db.query<{ a: Attachment[] }>('SELECT blob.attachments($1) AS a', [record])
  return rows[0]?.a ?? []
}
