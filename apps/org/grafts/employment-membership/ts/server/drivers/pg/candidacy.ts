import type { Db } from '@cella/org-db'
import type { Opened } from '../../../shared/models/path.ts'
import type { Candidacies, OpenCandidacies } from '../../ports/index.ts'

// The Candidacies port over `employment_membership.candidacy`, on a
// write's transaction.
export const postgres: OpenCandidacies = (tx: Db): Candidacies => ({
  async open(input) {
    const { rows } = await tx.query<Opened & { circle: string }>(
      `INSERT INTO employment_membership.candidacy (worker, "from", "to", shares, opened)
       SELECT w.address, w.start, cella.verdict_date() - 1, $2, cella.verdict_date() FROM employment.worker w
       WHERE w.address = $1 AND w.start < cella.verdict_date()
       RETURNING worker, to_char("from", 'YYYY-MM-DD') AS "from", to_char("to", 'YYYY-MM-DD') AS "to", shares, to_char(opened, 'YYYY-MM-DD') AS opened,
         (SELECT w.circle FROM employment.worker w WHERE w.address = candidacy.worker) AS circle`,
      [input.worker, input.shares],
    )
    return rows[0] ?? null
  },
})
