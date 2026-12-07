import type { Db } from '@cella/org-db'
import type { Open, Runs } from '../../ports/index.ts'

// The Runs port over `import.run`, on a write's transaction.
export const postgres: Open = (tx: Db): Runs => ({
  async record(run) {
    const { rows } = await tx.query<{ id: string; circle: string }>(
      `INSERT INTO import.run (kind, name, actor, day, dry, settled, refused, lines)
       VALUES ($1, $2, $3, cella.verdict_date(), $4, $5, $6, $7) RETURNING id, circle`,
      [run.kind, run.name, run.actor, run.dry, run.settled, run.refused, JSON.stringify(run.lines)],
    )
    return rows[0]
  },

  async lock(run) {
    const { rows } = await tx.query<{ replaced: string }>(
      `SELECT coalesce(encode(sha256(body), 'hex'), '') AS replaced FROM import.run WHERE id = $1 FOR UPDATE`,
      [run],
    )
    return rows[0]?.replaced ?? ''
  },

  async save(run, snapshot) {
    const { rows } = await tx.query<{ circle: string; snapshot: unknown }>(
      `UPDATE import.run SET body = $2 WHERE id = $1 RETURNING circle, cella.body_logged('import.run', 'id', id::text, body) AS snapshot`,
      [run, snapshot],
    )
    return rows[0] ?? null
  },
})
