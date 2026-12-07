import type { Db } from '@cella/org-db'
import type { Open, Reports } from '../../ports/index.ts'

// The Reports port over `report.report`, on a write's transaction.
export const postgres: Open = (tx: Db): Reports => ({
  async save(input, actor) {
    await tx.query(
      `INSERT INTO report.report (id, title, caption, definition, owner, saved)
       VALUES ($1, $2, $3, $4, $5, cella.verdict_date())
       ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, caption = EXCLUDED.caption, definition = EXCLUDED.definition, saved = EXCLUDED.saved
       WHERE report.report.owner = EXCLUDED.owner`,
      [input.id, input.title, input.caption, JSON.stringify(input.definition), actor],
    )
    const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM report.report WHERE id = $1', [input.id])
    return rows[0]?.circle ?? null
  },

  async lock(report) {
    const { rows } = await tx.query<{ replaced: string }>(
      `SELECT coalesce(encode(sha256(body), 'hex'), '') AS replaced FROM report.report WHERE id = $1 FOR UPDATE`,
      [report],
    )
    return rows[0]?.replaced ?? ''
  },

  async body(report, snapshot) {
    const { rows } = await tx.query<{ circle: string; snapshot: unknown }>(
      `UPDATE report.report SET body = $2 WHERE id = $1 RETURNING circle, cella.body_logged('report.report', 'id', id::text, body) AS snapshot`,
      [report, snapshot],
    )
    return rows[0] ?? null
  },
})
