import type { Db } from '@cella/org-db'
import type { Commission } from '../../../shared/models/evolve.ts'
import type { By, Commissions, Held, Open } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// The Commissions port over `contact_project.commission`, reading the
// project and its circle from `project.portfolio`, on the reader's
// connection for the ends and on a write's transaction for the rest.
export const postgres: Open = (tx: Db): Commissions => ({
  // Through the joined feat's published query, under the row-level policies
  // of whoever the connection reads as, so an end they cannot read is none.
  async ends(project, contact) {
    const { rows } = await tx.query<{ project: boolean; contact: boolean }>(
      'SELECT EXISTS (SELECT FROM project.readable WHERE id = $1) AS project, EXISTS (SELECT FROM contact.readable WHERE id = $2) AS contact',
      [project, contact],
    )
    return rows[0]
  },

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
