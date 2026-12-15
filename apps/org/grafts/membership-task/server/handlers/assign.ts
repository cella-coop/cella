import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { decide } from '@cella/org-models'
import { actions, type Assign } from '../../shared/models/actions.ts'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import { rules } from '../../shared/models/rules.ts'
import type { OpenAssignments } from '../ports/index.ts'

const op = 'membership-task:task:assign' satisfies keyof typeof actions

// One task given to a member, or taken from whoever had it when the
// member is none: the task and its assignee loaded, a task not there
// refused before anything is written, in the words of the graft's guard
// (`membership_task.assigns`); the command read as its domain event,
// `assigned`, by the actor on the verdict date, and evolved on the
// assignee loaded; judged by membership-task's rules over the task, in
// the rule's words; and appended. The guard judges it again as the notary
// settles it, the authority, and the graft's trigger refuses an assignee
// who is not an active member. The payload names the task's circle,
// which the guards read. It reaches the database only through the
// Assignments port, which `open` opens on the write's transaction; the
// api hands it the pg driver.
export const assigning = (input: Assign, open: OpenAssignments): Write<Assign & { circle: string }> => ({
  op,
  request: input,
  state: async (tx) => {
    const assignments = open(tx)
    const { task, assigned, by } = await assignments.load(input.task)
    if (!task) {
      throw refusal(`no task ${input.task}`)
    }
    const e = event({ n: 0, op, actor: by.actor, date: by.today, payload: { task: task.id, member: input.member }, v: versions })!
    const next = evolve(new Map(assigned ? [[assigned.task, assigned]] : []), e).get(task.id) ?? null
    const refused = decide(rules, op, { task: task.id })
    if (refused) {
      throw refusal(refused.refuse.reason, refused.refuse.fix)
    }
    await assignments.append(task.id, next)
    return { task: task.id, member: next?.member ?? null, circle: task.circle }
  },
  payload: (v) => ({ ...v }),
})

// Assigns tasks, each item alone, as its label declares.
export async function assign(items: readonly Assign[], deps: Deps, open: OpenAssignments, o: { atomic?: boolean } = {}): Promise<Called<Assign & { circle: string }>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => assigning(i, open)))
}
