import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions, type Assign } from '../../shared/models/actions.ts'
import type { OpenAssignments } from '../ports/index.ts'

const op = 'membership-task:task:assign' satisfies keyof typeof actions

// One task given to a member, or taken from whoever had it when the
// member is none. A task that does not exist is refused before anything
// is written, in the words of the graft's guard (`membership_task.assigns`),
// which also refuses an unassign writing no row, and its trigger an
// assignee who is not an active member. The payload names the task's
// circle, which the guards read. It reaches the database only through
// the Assignments port, which `open` opens on the write's transaction;
// the api hands it the pg driver.
export const assigning = (input: Assign, open: OpenAssignments): Write<Assign & { circle: string }> => ({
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

// Assigns tasks, each item alone, as its label declares.
export async function assign(items: readonly Assign[], deps: Deps, open: OpenAssignments, o: { atomic?: boolean } = {}): Promise<Called<Assign & { circle: string }>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => assigning(i, open)))
}
