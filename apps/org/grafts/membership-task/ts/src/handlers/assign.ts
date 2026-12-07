import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Deps } from '@cella/org-db'
import type { Assign, actions } from '../models/actions.ts'

const op = 'membership-task:task:assign' satisfies keyof typeof actions

// Gives a task to a member, or takes it from whoever had it when the
// member is none. A task that does not exist is refused before anything
// is written, in the words of the graft's guard (`membership_task.assigns`),
// which also refuses an unassign writing no row, and its trigger an
// assignee who is not an active member. The payload names the task's
// circle, which the guards read.
export async function assign(input: Assign, deps: Deps): Promise<Outcome<(typeof actions)[typeof op], Assign & { circle: string }>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM task.task WHERE id = $1', [input.task])
      if (!rows[0]) {
        throw refusal(`no task ${input.task}`)
      }
      if (input.member) {
        await tx.query(
          `INSERT INTO membership_task.assignment (task, member) VALUES ($1, $2)
           ON CONFLICT (task) DO UPDATE SET member = excluded.member`,
          [input.task, input.member],
        )
      } else {
        await tx.query('DELETE FROM membership_task.assignment WHERE task = $1', [input.task])
      }
      return { ...input, circle: rows[0].circle }
    },
    payload: (v) => ({ ...v }),
  })
}
