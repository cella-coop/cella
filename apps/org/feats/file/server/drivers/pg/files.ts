import type { Db } from '@cella/org-db'
import type { Claim, Files, Held, Open } from '../../ports/index.ts'

// The Files port over `file.file`, on the reader's connection for a load
// and on a write's transaction for the rest.
export const postgres: Open = (tx: Db): Files => ({
  // Under the row-level policies of whoever the connection reads as, so a
  // file its reader cannot read is none.
  async load(file) {
    const { rows } = await tx.query<Held>('SELECT id, circle FROM file.file WHERE id = $1', [file])
    return rows[0] ?? null
  },

  async claim() {
    const { rows } = await tx.query<Claim>(
      `SELECT 'fi-' || to_char(nextval('file.number'), 'FM9999999999999990000') AS file,
         circle.assembly() AS circle, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`,
    )
    return rows[0]
  },

  async append(next, circle) {
    const { rowCount } = await tx.query(
      'INSERT INTO file.file (circle, id, blob, class, subject, uploader) VALUES ($1, $2, $3, $4, $5, $6)',
      [circle, next.id, next.blob, next.class, next.subject, next.uploader],
    )
    return rowCount === 1
  },

  async lock(file) {
    const { rows } = await tx.query<{ replaced: string }>(
      `SELECT coalesce(encode(sha256(body), 'hex'), '') AS replaced FROM file.file WHERE id = $1 FOR UPDATE`,
      [file],
    )
    return rows[0]?.replaced ?? ''
  },

  async save(file, snapshot) {
    const { rows } = await tx.query<{ circle: string; snapshot: unknown }>(
      `UPDATE file.file SET body = $2 WHERE id = $1 RETURNING circle, cella.body_logged('file.file', 'id', id::text, body) AS snapshot`,
      [file, snapshot],
    )
    return rows[0] ?? null
  },
})
