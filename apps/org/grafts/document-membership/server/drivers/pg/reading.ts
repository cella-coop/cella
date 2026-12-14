import type { Db } from '@cella/org-db'
import type { Open, Reading } from '../../ports/index.ts'

// The Reading port over the document feat's versions and
// `document_membership.reading`.
export const postgres: Open = (tx: Db): Reading => ({
  async circleOf(version) {
    const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM document.version WHERE id = $1', [version])
    return rows[0]?.circle
  },

  async read(version, member) {
    const { rows } = await tx.query<{ read: string }>(
      `INSERT INTO document_membership.reading (version, member, read) VALUES ($1, $2, cella.verdict_date())
       ON CONFLICT (version, member) DO UPDATE SET read = document_membership.reading.read
       RETURNING to_char(read, 'YYYY-MM-DD') AS read`,
      [version, member],
    )
    return rows[0].read
  },
})
