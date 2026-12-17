import type { Db } from '@cella/org-db'
import type { Open, Tabling } from '../../ports/index.ts'

// The Tabling port over `meeting_motion.*`.
export const postgres: Open = (tx: Db): Tabling => ({
  async append(next) {
    await tx.query('INSERT INTO meeting_motion.tabled (item, meeting, motion) VALUES ($1, $2, $3)', [next.item, next.meeting, next.motion])
  },
})
