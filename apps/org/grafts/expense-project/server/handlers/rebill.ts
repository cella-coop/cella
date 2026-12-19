import { atomic, call, refusal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { day, decide, words, type Declared } from '@cella/org-models'
import { actions } from '../../shared/models/commands.ts'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import type { Rebill } from '../../shared/models/rebill.ts'
import { known, rules } from '../../shared/models/rules.ts'
import type { Claimed, Open, Project } from '../ports/index.ts'

const op = 'expense-project:expense:rebill' satisfies keyof typeof actions

// A refusal in a rule's words, its reason and its fix, each `{field}`
// the value `state` holds, as its guard says them.
const refusing = (rule: Declared, state: Parameters<typeof words>[1]): Error => {
  const { reason, fix } = words(rule, state)
  return refusal(reason, fix)
}

// The expense and the project a rebill names, as its reader loads them,
// before the write's transaction: an expense not there, or one they
// cannot read, refused in the same words, so a refusal never tells that
// an expense exists; a project they cannot read loaded as none, which
// the rules refuse as they refuse a project not there.
const loading = (input: Rebill, open: Open) => async (db: Db): Promise<{ expense: Claimed; project: Project | null }> => {
  const { expense, project } = await open(db).load(input.expense, input.project)
  if (!expense) {
    throw refusing(known, { named: input.expense })
  }
  return { expense, project }
}

// One expense filed under the project it was spent for, replacing any
// project it was under: the expense and the project loaded as its
// reader, an expense not there refused before anything is written; the
// filing read in the write's transaction; the command read as its domain
// event, `rebilled`, by the actor on the verdict date, and evolved on the
// filing read; judged by expense-project's rules over the filing evolve
// leaves, in the rule's words; and appended. The guard,
// `expense_project.files`, judges it again as the notary settles it, the
// authority. The payload names the expense's circle, which the guards
// read.
export const rebilling = (input: Rebill, open: Open): Write<Rebill & { circle: string }, { expense: Claimed; project: Project | null }> => ({
  op,
  request: input,
  load: loading(input, open),
  state: async (tx, _, { expense: x, project: p }) => {
    const rebills = open(tx)
    const { filed, by } = await rebills.filed(x.id)
    const e = event({ n: 0, op, actor: by.actor, date: by.today, payload: { ...input }, v: versions })!
    const next = evolve(new Map(filed ? [[filed.expense, filed]] : []), e).get(x.id)!
    const project = p?.id === next.project ? p : null
    const state = {
      named: x.id,
      id: x.id,
      member: x.member,
      status: x.status,
      under: input.project,
      project: project?.id ?? null,
      archived: project?.archived ? day(project.archived) : null,
      actor: by.actor,
    }
    const refused = decide(rules, op, state)
    if (refused) {
      throw refusing(refused, state)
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
