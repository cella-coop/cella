import type { Db } from '@cella/org-db'
import type { Open, Tabling } from '../../ports/index.ts'

// The Tabling port over the motion feat's motions and
// `meeting_motion.*`.
export const postgres: Open = (tx: Db): Tabling => ({
  // Through the joined feat's published query, under the row-level policies
  // of whoever the connection reads as, so a motion they cannot read is
  // none.
  async reads(motion) {
    const { rows } = await tx.query<{ reads: boolean }>('SELECT EXISTS (SELECT FROM motion.readable WHERE id = $1) AS reads', [motion])
    return rows[0].reads
  },

  async append(next) {
    await tx.query('INSERT INTO meeting_motion.tabled (item, meeting, motion) VALUES ($1, $2, $3)', [next.item, next.meeting, next.motion])
  },
})
