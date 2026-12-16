import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions, type Share } from '../../shared/models/actions.ts'
import type { OpenCrews } from '../ports/index.ts'

const op = 'membership-project:project:share' satisfies keyof typeof actions

type Granted = Share & { circle?: string; currency: string; share: number; granted: string }

// One member's share of a project's budget, granted on the verdict date.
// The graft's trigger refuses one beyond what is left of the budget, or to
// a member who is not active. The payload names the project's circle,
// which the guard reads the set-budget mandate's scope against, and the
// share's id, day and currency, the project's, which its fold grants it
// under; a share naming another currency is refused. It reaches the
// database only through the Crews port, which `open` opens on the
// write's transaction; the api hands it the pg driver.
export const sharing = (input: Share, open: OpenCrews): Write<Granted> => ({
  op,
  request: input,
  state: async (tx) => {
    const crews = open(tx)
    const granted = await crews.grant(input)
    if (input.currency != null && input.currency !== granted.currency) {
      throw refusal(`${input.project} is budgeted in ${granted.currency}, and this share is in ${input.currency}`, `grant it in ${granted.currency}`)
    }
    const circle = (await crews.circle(input.project)) ?? undefined
    return { ...input, circle, currency: granted.currency, share: Number(granted.id), granted: granted.granted }
  },
  payload: (v) => ({ ...v }),
})

// Grants shares of projects' budgets, all or none, as its label declares:
// each item sees what the items before it spent, so a call that spends
// past what is left is refused whole.
export async function share(items: readonly Share[], deps: Deps, open: OpenCrews, o: { atomic?: boolean } = {}): Promise<Called<Granted>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => sharing(i, open)))
}
