import type { Db } from '@cella/org-db'
import type { Claim, Held, Open, Runs } from '../../ports/index.ts'

// The Runs port over `import.run`, on the reader's connection for a load
// and on a write's transaction for the rest.
export const postgres: Open = (tx: Db): Runs => ({
  // Under the row-level policies of whoever the connection reads as, so a
  // run its reader cannot read is none.
  async load(run) {
    const { rows } = await tx.query<Held>('SELECT id, circle FROM import.run WHERE id = $1', [run])
    return rows[0] ?? null
  },

  async claim() {
    const { rows } = await tx.query<Claim>(
      `SELECT 'im-' || to_char(nextval('import.number'), 'FM9999999999999990000') AS run,
         circle.assembly() AS circle, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`,
    )
    return rows[0]
  },

  async append(next, circle) {
    const { rowCount } = await tx.query(
      `INSERT INTO import.run (circle, id, kind, name, actor, day, dry, settled, refused, lines)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [circle, next.id, next.kind, next.name, next.actor, next.day, next.dry, next.settled, next.refused, JSON.stringify(next.lines)],
    )
    return rowCount === 1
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
