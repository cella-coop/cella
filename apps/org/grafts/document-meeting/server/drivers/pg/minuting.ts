import type { Db } from '@cella/org-db'
import type { Minuting, Open } from '../../ports/index.ts'

// Who writes is read as the write's transaction holds it (`write` sets
// it; the notary's `cella.actor()` names them only as it judges).
// The Minuting port over `document_meeting.minutes`.
export const postgres: Open = (tx: Db): Minuting => ({
  async load(meeting) {
    const { rows } = await tx.query<{ document: string | null; actor: string; today: string }>(
      `SELECT (SELECT document FROM document_meeting.minutes WHERE meeting = $1) AS document,
         current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`,
      [meeting],
    )
    const r = rows[0]
    return { minutes: r.document === null ? null : { meeting, document: r.document }, by: { actor: r.actor, today: r.today } }
  },

  async append(next) {
    await tx.query('INSERT INTO document_meeting.minutes (meeting, document) VALUES ($1, $2)', [next.meeting, next.document])
  },
})
