import type { Db } from '@cella/org-db'
import type { Commission } from '../../../shared/models/evolve.ts'
import type { By, Commissions, Held, Open } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// The Commissions port over `contact_project.commission`, reading the
// project and its circle from `project.portfolio`, on a write's
// transaction.
export const postgres: Open = (tx: Db): Commissions => ({
  async load(project) {
    const { rows } = await tx.query<{ p: Held | null; c: Commission | null } & By>(
      `SELECT (SELECT row_to_json(r) FROM (SELECT p.circle, p.id FROM project.portfolio p WHERE p.id = $1) r) AS p,
         (SELECT row_to_json(r) FROM (SELECT c.project, c.contact FROM contact_project.commission c WHERE c.project = $1) r) AS c,
         ${by}`,
      [project],
    )
    const { p, c, actor, today } = rows[0]
    return { project: p, commissioned: c, by: { actor, today } }
  },

  async append(next) {
    await tx.query(
      `INSERT INTO contact_project.commission (project, contact) VALUES ($1, $2)
       ON CONFLICT (project) DO UPDATE SET contact = excluded.contact`,
      [next.project, next.contact],
    )
  },
})
