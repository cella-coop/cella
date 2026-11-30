import type { Db } from '@cella/org-db'
import type { Files, Open } from '../../ports/index.ts'

// The Files port over `file.file`, on a write's transaction.
export const postgres: Open = (tx: Db): Files => ({
  async store(blob, input, actor) {
    const { rows } = await tx.query<{ id: string }>(
      'INSERT INTO file.file (blob, class, subject, uploader) VALUES ($1, $2, $3, $4) RETURNING id',
      [blob, input.class, input.subject, actor],
    )
    return rows[0].id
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
