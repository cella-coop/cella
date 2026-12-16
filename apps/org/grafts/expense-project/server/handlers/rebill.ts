import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { day, decide } from '@cella/org-models'
import { actions } from '../../shared/models/actions.ts'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import type { Rebill } from '../../shared/models/rebill.ts'
import { rules } from '../../shared/models/rules.ts'
import type { Open } from '../ports/index.ts'

const op = 'expense-project:expense:rebill' satisfies keyof typeof actions

// One expense filed under the project it was spent for, replacing any
// project it was under: the expense, its filing and the project loaded,
// an expense not there refused before anything is written; the command
// read as its domain event, `rebilled`, by the actor on the verdict date,
// and evolved on the filing loaded; judged by expense-project's rules over
// the filing evolve leaves, in the rule's words; and appended. The guard,
// `expense_project.files`, judges it again as the notary settles it, the
// authority. The payload names the expense's circle, which the guards
// read.
export const rebilling = (input: Rebill, open: Open): Write<Rebill & { circle: string }> => ({
  op,
  request: input,
  state: async (tx) => {
    const rebills = open(tx)
    const { expense: x, filed, project: p, by } = await rebills.load(input.expense, input.project)
    if (!x) {
      throw refusal(`no expense ${input.expense}`)
    }
    const e = event({ n: 0, op, actor: by.actor, date: by.today, payload: { ...input }, v: versions })!
    const next = evolve(new Map(filed ? [[filed.expense, filed]] : []), e).get(x.id)!
    const project = p?.id === next.project ? p : null
    const refused = decide(rules, op, {
      id: x.id,
      member: x.member,
      status: x.status,
      project: project?.id ?? null,
      archived: project?.archived ? day(project.archived) : null,
      actor: by.actor,
    })
    if (refused) {
      throw refusal(refused.refuse.reason, refused.refuse.fix)
    }
    await rebills.append(next)
    return { ...next, circle: x.circle }
  },
  payload: (v) => ({ ...v }),
})

// Files expenses under projects, each item alone, as its label declares.
export async function rebill(items: readonly Rebill[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Rebill & { circle: string }>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => rebilling(i, open)))
}
