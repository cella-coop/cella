import type { Db } from '@cella/org-db'
import type { Files, Open } from '../interfaces/index.ts'

// The Files port over `file.file`, on a write's transaction.
export const postgres: Open = (tx: Db): Files => ({
  async store(input, actor) {
    const { rows } = await tx.query<{ id: string; hash: string }>(
      `INSERT INTO file.file (class, subject, name, type, size, bytes, uploader, uploaded)
       VALUES ($1, $2, $3, $4, $5, $6, $7, cella.verdict_date())
       RETURNING id, encode(hash, 'hex') AS hash`,
      [input.class, input.subject, input.name, input.type, input.bytes.length, Buffer.from(input.bytes), actor],
    )
    return rows[0]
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
