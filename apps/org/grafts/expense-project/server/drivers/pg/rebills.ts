import type { Db } from '@cella/org-db'
import type { Rebill } from '../../../shared/models/rebill.ts'
import type { By, Claimed, Open, Project, Rebills } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// The Rebills port over `expense_project.rebill`, on a write's transaction.
export const postgres: Open = (tx: Db): Rebills => ({
  async load(expense, project) {
    const { rows } = await tx.query<{ e: Claimed | null; f: Rebill | null; p: Project | null } & By>(
      `SELECT (SELECT row_to_json(r) FROM (SELECT e.circle, e.id, e.member, e.status FROM expense.claims e WHERE e.id = $1) r) AS e,
         (SELECT row_to_json(r) FROM (SELECT f.expense, f.project FROM expense_project.rebill f WHERE f.expense = $1) r) AS f,
         (SELECT row_to_json(r) FROM (SELECT p.id, to_char(p.archived, 'YYYY-MM-DD') AS archived FROM project.portfolio p WHERE p.id = $2) r) AS p,
         ${by}`,
      [expense, project],
    )
    const { e, f, p, actor, today } = rows[0]
    return { expense: e, filed: f, project: p, by: { actor, today } }
  },

  async append(next) {
    await tx.query(
      `INSERT INTO expense_project.rebill (expense, project) VALUES ($1, $2)
       ON CONFLICT (expense) DO UPDATE SET project = excluded.project`,
      [next.expense, next.project],
    )
  },
})
