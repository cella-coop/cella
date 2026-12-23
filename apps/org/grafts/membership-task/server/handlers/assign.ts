import { atomic, call, refusal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { decide, words } from '@cella/org-models'
import { actions, type Assign } from '../../shared/models/commands.ts'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import { held, rules } from '../../shared/models/rules.ts'
import type { OpenAssignments } from '../ports/index.ts'

const op = 'membership-task:task:assign' satisfies keyof typeof actions

// The task as its reader loads it, before the write's transaction: one
// not there, or one they cannot read, refused in the same words, so a
// refusal never tells that a task exists.
const loading = (task: string, open: OpenAssignments) => async (db: Db): Promise<void> => {
  if (!(await open(db).reads(task))) {
    const { reason, fix } = words(held, { named: task })
    throw refusal(reason, fix)
  }
}

// One task given to a member, or taken from whoever had it when the
// member is none: the task, as its reader loads it before the write's
// transaction, one not there or one its actor cannot read refused there,
// and again with its assignee in the write's transaction, a task not
// there refused before anything is written, each in the words of the
// graft's guard (`membership_task.assigns`); the command read as its
// domain event, `assigned`, by the actor on the verdict date, and evolved
// on the assignee loaded; judged by membership-task's rules over the
// task, in the rule's words; and appended. The guard judges it again as
// the notary settles it, the authority, and the graft's trigger refuses
// an assignee who is not an active member. The payload names the task's
// circle, which the guards read. It reaches the database only through the
// Assignments port, which `open` opens on the reader's connection for its
// load and on the write's transaction for the rest; the api hands it the
// pg driver.
export const assigning = (input: Assign, open: OpenAssignments): Write<Assign & { circle: string }> => ({
  op,
  request: input,
  load: loading(input.task, open),
  state: async (tx) => {
    const assignments = open(tx)
    const { task, assigned, by } = await assignments.load(input.task)
    if (!task) {
      const { reason, fix } = words(held, { named: input.task })
      throw refusal(reason, fix)
    }
    const e = event({ n: 0, op, actor: by.actor, date: by.today, payload: { task: task.id, member: input.member }, v: versions })!
    const next = evolve(new Map(assigned ? [[assigned.task, assigned]] : []), e).get(task.id) ?? null
    const judged = { named: input.task, task: task.id }
    const refused = decide(rules, op, judged)
    if (refused) {
      const { reason, fix } = words(refused, judged)
      throw refusal(reason, fix)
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
