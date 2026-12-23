import type { Db } from '@cella/org-db'
import type { Generating, Open, Regenerating } from '../../ports/index.ts'

// The Generating port over core's policies and the document feat's
// generated documents.
export const postgres: Open = (tx: Db): Generating => ({
  async generated(action) {
    const { rows } = await tx.query<Regenerating>(
      `SELECT g.document, to_char(CASE WHEN p.id = $1 THEN p.applies ELSE p.ends END, 'YYYY-MM-DD') AS day
       FROM policy.policy p JOIN document.generating g ON g.circle = p.circle
       WHERE p.id = $1 OR p.ended_by = $1
       ORDER BY g.document`,
      [action],
    )
    return rows
  },
})
