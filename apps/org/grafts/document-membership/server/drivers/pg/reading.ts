import type { Db } from '@cella/org-db'
import type { Open, Reading } from '../../ports/index.ts'

// Who writes is read as the write's transaction holds it (`write` sets
// it; the notary's `cella.actor()` names them only as it judges).
// The Reading port over the document feat's versions and
// `document_membership.reading`.
export const postgres: Open = (tx: Db): Reading => ({
  // Through the joined feat's published query, under the row-level policies
  // of whoever the connection reads as, so one they cannot read is none.
  async reads(version) {
    const { rows } = await tx.query<{ reads: boolean }>('SELECT EXISTS (SELECT FROM document.versions WHERE id = $1) AS reads', [version])
    return rows[0].reads
  },

  async load(version, member) {
    const { rows } = await tx.query<{ circle: string | null; read: string | null; actor: string; today: string }>(
      `SELECT (SELECT circle FROM document.versions WHERE id = $1) AS circle,
         (SELECT to_char(read, 'YYYY-MM-DD') FROM document_membership.reading WHERE version = $1 AND member = $2) AS read,
         current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`,
      [version, member],
    )
    const r = rows[0]
    return { circle: r.circle ?? undefined, read: r.read === null ? null : { version, member, read: r.read }, by: { actor: r.actor, today: r.today } }
  },

  async append(next) {
    await tx.query(
      `INSERT INTO document_membership.reading (version, member, read) VALUES ($1, $2, $3)
       ON CONFLICT (version, member) DO NOTHING`,
      [next.version, next.member, next.read],
    )
  },
})
