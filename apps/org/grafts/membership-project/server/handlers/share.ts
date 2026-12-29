import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions, type Share } from '../../shared/models/commands.ts'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import type { OpenPlaces } from '../ports/index.ts'
import { loading } from './project.ts'

const op = 'membership-project:project:share' satisfies keyof typeof actions

type Granted = Share & { circle: string; currency: string; share: number; granted: string }

// One member's share of a project's budget, granted on the verdict date.
// It loads, evolves and appends (architecture/code.md, "Handlers"), as
// expense's grafts do: the project, as its reader loads it before the
// write's transaction, one not there or one its actor cannot read refused
// there, and again with the id the share takes in the write's
// transaction, a project not there refused before anything is written,
// each in the words of the graft's trigger, and a share naming a currency
// other than the project's refused; the command read as its domain event,
// `shared`, in the project's currency, by the actor on the verdict date,
// and evolved; and the share evolve leaves appended. Membership-project
// declares no rule on a share: its trigger refuses one beyond what is
// left of the budget, under the project's lock, the bound, or to a member
// who is not active, as the notary settles the write, the authority. The
// payload names the project's circle, which the guard reads the
// set-budget mandate's scope against, and the share's id, day and
// currency, which its fold grants it under. It reaches the database only
// through the Places port, which `open` opens on the reader's connection
// for its load and on the write's transaction for the rest; the api hands
// it the pg driver.
export const sharing = (input: Share, open: OpenPlaces): Write<Granted> => ({
  op,
  request: input,
  load: loading(input.project, open),
  state: async (tx) => {
    const places = open(tx)
    const { project, share: id, by } = await places.claim(input.project)
    if (!project) {
      throw refusal(`no project ${input.project}`)
    }
    if (input.currency != null && input.currency !== project.currency) {
      throw refusal(`${input.project} is budgeted in ${project.currency}, and this share is in ${input.currency}`, `grant it in ${project.currency}`)
    }
    const payload = { project: project.id, member: input.member, amount: input.amount, currency: project.currency, share: id, granted: by.today }
    const e = event({ n: 0, op, actor: by.actor, date: by.today, payload, v: versions }, project.currency)!
    const next = evolve({ shares: new Map(), placed: new Map() }, e).shares.get(id)!
    await places.grant(next)
    return { project: next.project, member: next.member, amount: next.amount, circle: project.circle, currency: next.currency, share: next.id, granted: next.granted }
  },
  payload: (v) => ({ ...v }),
})

// Grants shares of projects' budgets, all or none, as its label declares:
// each item sees what the items before it spent, so a call that spends
// past what is left is refused whole.
export async function share(items: readonly Share[], deps: Deps, open: OpenPlaces, o: { atomic?: boolean } = {}): Promise<Called<Granted>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => sharing(i, open)))
}
