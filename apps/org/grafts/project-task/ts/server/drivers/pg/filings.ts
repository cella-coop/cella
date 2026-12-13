import type { Db } from '@cella/org-db'
import type { Filings, OpenFilings } from '../../ports/index.ts'

// The Filings port over `project_task.filing`, reading the task's circle
// from `task.task`, on a write's transaction.
export const postgres: OpenFilings = (tx: Db): Filings => ({
  async file(f) {
    await tx.query(
      `INSERT INTO project_task.filing (task, project, milestone) VALUES ($1, $2, $3)
       ON CONFLICT (task) DO UPDATE SET project = excluded.project, milestone = excluded.milestone`,
      [f.task, f.project, f.milestone ?? null],
    )
  },
  async circle(task) {
    const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM task.task WHERE id = $1', [task])
    return rows[0]?.circle ?? null
  },
})
