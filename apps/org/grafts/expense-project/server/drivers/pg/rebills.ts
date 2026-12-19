import type { Db } from '@cella/org-db'
import type { Rebill } from '../../../shared/models/rebill.ts'
import type { By, Claimed, Open, Project, Rebills } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// The Rebills port over `expense_project.rebill`, on the reader's
// connection for a load and on a write's transaction for the rest.
export const postgres: Open = (tx: Db): Rebills => ({
  // Through the joined feat's published query, under the row-level policies
  // of whoever the connection reads as, so an expense or a project they
  // cannot read is none.
  async load(expense, project) {
    const { rows } = await tx.query<{ e: Claimed | null; p: Project | null }>(
      `SELECT (SELECT row_to_json(r) FROM (SELECT e.circle, e.id, e.member, e.status FROM expense.readable e WHERE e.id = $1) r) AS e,
         (SELECT row_to_json(r) FROM (SELECT p.id, to_char(p.archived, 'YYYY-MM-DD') AS archived FROM project.readable p WHERE p.id = $2) r) AS p`,
      [expense, project],
    )
    const { e, p } = rows[0]
    return { expense: e, project: p }
  },

  async filed(expense) {
    const { rows } = await tx.query<{ f: Rebill | null } & By>(
      `SELECT (SELECT row_to_json(r) FROM (SELECT f.expense, f.project FROM expense_project.rebill f WHERE f.expense = $1) r) AS f, ${by}`,
      [expense],
    )
    const { f, actor, today } = rows[0]
    return { filed: f, by: { actor, today } }
  },

  async append(next) {
    await tx.query(
      `INSERT INTO expense_project.rebill (expense, project) VALUES ($1, $2)
       ON CONFLICT (expense) DO UPDATE SET project = excluded.project`,
      [next.expense, next.project],
    )
  },
})
