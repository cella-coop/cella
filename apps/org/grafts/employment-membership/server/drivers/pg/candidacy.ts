import type { Db } from '@cella/org-db'
import type { Opened } from '../../../shared/models/path.ts'
import type { By, Candidacies, Member, OpenCandidacies, Worker } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), the verdict
// date and the day before it.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today,
  to_char(cella.verdict_date() - 1, 'YYYY-MM-DD') AS eve`

// The Candidacies port over `employment_membership.candidacy`, on
// the reader's connection for `reads` and on a write's transaction for
// the rest.
export const postgres: OpenCandidacies = (tx: Db): Candidacies => ({
  // Through the joined feat's published query, under the row-level policies
  // of whoever the connection reads as, so one they cannot read is none.
  async reads(worker) {
    const { rows } = await tx.query<{ reads: boolean }>('SELECT EXISTS (SELECT FROM employment.readable WHERE address = $1) AS reads', [worker])
    return rows[0].reads
  },

  async load(worker) {
    const { rows } = await tx.query<{ w: Worker | null; m: Member | null; c: Opened | null } & By>(
      `SELECT (SELECT row_to_json(r) FROM (SELECT w.address, to_char(w.start, 'YYYY-MM-DD') AS start, w.circle FROM employment.contracts w WHERE w.address = $1) r) AS w,
         (SELECT row_to_json(r) FROM (SELECT m.status, to_char(m.applied, 'YYYY-MM-DD') AS applied FROM membership.roster m WHERE m.address = $1) r) AS m,
         (SELECT row_to_json(r) FROM (SELECT c.worker, to_char(c."from", 'YYYY-MM-DD') AS "from", to_char(c."to", 'YYYY-MM-DD') AS "to", c.shares,
           to_char(c.opened, 'YYYY-MM-DD') AS opened FROM employment_membership.candidacy c WHERE c.worker = $1) r) AS c,
         ${by}`,
      [worker],
    )
    const { w, m, c, actor, today, eve } = rows[0]
    return { worker: w, member: m, candidacy: c, by: { actor, today, eve } }
  },

  async append(next) {
    await tx.query(
      `INSERT INTO employment_membership.candidacy (worker, "from", "to", shares, opened) VALUES ($1, $2, $3, $4, $5)`,
      [next.worker, next.from, next.to, next.shares, next.opened],
    )
  },
})
