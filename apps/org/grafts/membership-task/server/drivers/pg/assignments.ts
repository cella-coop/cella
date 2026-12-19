import type { Db } from '@cella/org-db'
import type { Assignee } from '../../../shared/models/evolve.ts'
import type { Assignments, By, Held, OpenAssignments } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// The Assignments port over `membership_task.assignment`, reading the
// task and its circle from `task.worklist`, on the reader's connection for
// `reads` and on a write's transaction for the rest.
export const postgres: OpenAssignments = (tx: Db): Assignments => ({
  // Through the joined feat's published query, under the row-level policies
  // of whoever the connection reads as, so one they cannot read is none.
  async reads(task) {
    const { rows } = await tx.query<{ reads: boolean }>('SELECT EXISTS (SELECT FROM task.readable WHERE id = $1) AS reads', [task])
    return rows[0].reads
  },

  async load(task) {
    const { rows } = await tx.query<{ t: Held | null; a: Assignee | null } & By>(
      `SELECT (SELECT row_to_json(r) FROM (SELECT t.circle, t.id FROM task.worklist t WHERE t.id = $1) r) AS t,
         (SELECT row_to_json(r) FROM (SELECT a.task, a.member FROM membership_task.assignment a WHERE a.task = $1) r) AS a,
         ${by}`,
      [task],
    )
    const { t, a, actor, today } = rows[0]
    return { task: t, assigned: a, by: { actor, today } }
  },
  async append(task, next) {
    if (next) {
      await tx.query(
        `INSERT INTO membership_task.assignment (task, member) VALUES ($1, $2)
         ON CONFLICT (task) DO UPDATE SET member = excluded.member`,
        [next.task, next.member],
      )
    } else {
      await tx.query('DELETE FROM membership_task.assignment WHERE task = $1', [task])
    }
  },
})
