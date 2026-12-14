import type { Db } from '@cella/org-db'
import type { Open, Tabling } from '../../ports/index.ts'

// The Tabling port over the motion feat's motions and `meeting_motion.*`.
export const postgres: Open = (tx: Db): Tabling => ({
  // Read as the member reads it (`circle.reads`), never as the write's
  // transaction does, which sees every circle.
  async title(motion) {
    const { rows } = await tx.query<{ title: string }>(
      `SELECT title FROM motion.motion WHERE id = $1 AND circle = ANY ((SELECT circle.reads('{motion}'))::text[])`,
      [motion],
    )
    return rows[0]?.title
  },

  async tabled(item, meeting, motion) {
    await tx.query('INSERT INTO meeting_motion.tabled (item, meeting, motion) VALUES ($1, $2, $3)', [item, meeting, motion])
  },
})
