import type { Db } from '@cella/org-db'
import type { Minuting, Open } from '../../ports/index.ts'

// The Minuting port over `document_meeting.minutes`.
export const postgres: Open = (tx: Db): Minuting => ({
  async kept(meeting) {
    const { rows } = await tx.query<{ document: string }>('SELECT document FROM document_meeting.minutes WHERE meeting = $1', [meeting])
    return rows[0]?.document
  },

  async keep(meeting, document) {
    await tx.query('INSERT INTO document_meeting.minutes (meeting, document) VALUES ($1, $2)', [meeting, document])
  },
})
