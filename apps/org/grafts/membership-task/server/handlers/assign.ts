import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Deps } from '@cella/org-db'
import type { Assign, actions } from '../../shared/models/actions.ts'
import type { OpenAssignments } from '../ports/index.ts'

const op = 'membership-task:task:assign' satisfies keyof typeof actions

// Gives a task to a member, or takes it from whoever had it when the
// member is none. A task that does not exist is refused before anything
// is written, in the words of the graft's guard (`membership_task.assigns`),
// which also refuses an unassign writing no row, and its trigger an
// assignee who is not an active member. The payload names the task's
// circle, which the guards read. It reaches the database only through
// the Assignments port, which `open` opens on the write's transaction;
// the api hands it the pg driver.
export async function assign(input: Assign, deps: Deps, open: OpenAssignments): Promise<Outcome<(typeof actions)[typeof op], Assign & { circle: string }>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const assignments = open(tx)
      const circle = await assignments.circle(input.task)
      if (!circle) {
        throw refusal(`no task ${input.task}`)
      }
      await assignments.assign(input)
      return { ...input, circle }
    },
    payload: (v) => ({ ...v }),
  })
}
