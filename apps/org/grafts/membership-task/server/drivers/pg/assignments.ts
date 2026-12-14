import type { Db } from '@cella/org-db'
import type { Assignments, OpenAssignments } from '../../ports/index.ts'

// The Assignments port over `membership_task.assignment`, reading the
// task's circle from `task.task`, on a write's transaction.
export const postgres: OpenAssignments = (tx: Db): Assignments => ({
  async circle(task) {
    const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM task.task WHERE id = $1', [task])
    return rows[0]?.circle ?? null
  },
  async assign(input) {
    if (input.member) {
      await tx.query(
        `INSERT INTO membership_task.assignment (task, member) VALUES ($1, $2)
         ON CONFLICT (task) DO UPDATE SET member = excluded.member`,
        [input.task, input.member],
      )
    } else {
      await tx.query('DELETE FROM membership_task.assignment WHERE task = $1', [input.task])
    }
  },
})
