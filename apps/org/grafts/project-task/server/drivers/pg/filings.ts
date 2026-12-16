import type { Db } from '@cella/org-db'
import type { Filing } from '../../../shared/models/evolve.ts'
import type { By, Filings, Held, OpenFilings } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// The Filings port over `project_task.filing`, reading the task and its
// circle from `task.worklist`, on the reader's connection for the ends and on
// a write's transaction for the rest.
export const postgres: OpenFilings = (tx: Db): Filings => ({
  // Through the joined feat's published query, under the row-level policies
  // of whoever the connection reads as, so an end they cannot read is none;
  // a task not named, as one a creation makes, is read as there.
  async ends(task, project) {
    const { rows } = await tx.query<{ task: boolean; project: boolean }>(
      'SELECT $1::text IS NULL OR EXISTS (SELECT FROM task.readable WHERE id = $1) AS task, EXISTS (SELECT FROM project.readable WHERE id = $2) AS project',
      [task, project],
    )
    return rows[0]
  },
  async load(task) {
    const { rows } = await tx.query<{ t: Held | null; f: Filing | null } & By>(
      `SELECT (SELECT row_to_json(r) FROM (SELECT t.circle, t.id FROM task.worklist t WHERE t.id = $1) r) AS t,
         (SELECT row_to_json(r) FROM (SELECT f.task, f.project, f.milestone FROM project_task.filing f WHERE f.task = $1) r) AS f,
         ${by}`,
      [task],
    )
    const { t, f, actor, today } = rows[0]
    return { task: t, filed: f, by: { actor, today } }
  },
  async append(next) {
    await tx.query(
      `INSERT INTO project_task.filing (task, project, milestone) VALUES ($1, $2, $3)
       ON CONFLICT (task) DO UPDATE SET project = excluded.project, milestone = excluded.milestone`,
      [next.task, next.project, next.milestone],
    )
  },
})
