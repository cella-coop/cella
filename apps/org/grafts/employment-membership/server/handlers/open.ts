import { atomic, call, done, refusal, single, type Called, type Deps, type Done, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/actions.ts'
import type { Open, Opened } from '../../shared/models/path.ts'
import type { OpenCandidacies } from '../ports/index.ts'

const op = 'employment-membership:candidacy:open' satisfies keyof typeof actions

// One worker's own candidacy, opened on the verdict date, the day they
// applied: their probation from their hire to the day before, and the
// shares they will subscribe. `employment_membership.opens` refuses one
// for someone else, for a member, or for one who has not applied that
// day; one for someone not yet working, or no worker at all, is refused
// before the notary in the handler's words, and a second by the
// candidacy's key. It names the worker's circle, which the guards read.
// It reaches the database only through the Candidacies port, which
// `reach` opens on the write's transaction; the api hands it the pg
// driver.
export const opening = (input: Open, reach: OpenCandidacies): Write<Opened & { circle: string }> => ({
  op,
  request: input,
  state: async (tx) => {
    const opened = await reach(tx).open(input)
    if (!opened) {
      throw refusal('the candidacy names no worker yet: a candidacy runs from a hire', 'name a worker the coop has hired')
    }
    return opened
  },
  payload: (v) => ({ ...v }),
})

// Opens candidacies, each item alone, as its label declares.
export async function open(items: readonly Open[], deps: Deps, reach: OpenCandidacies, o: { atomic?: boolean } = {}): Promise<Called<Opened & { circle: string }>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => opening(i, reach)))
}

// What follows an application: the applicant's candidacy, opened by
// `open` as their own write, a call of one, signed by them by the same
// right, pledging the shares their application did.
export async function opened(request: unknown, deps: Deps, reach: OpenCandidacies): Promise<Done[]> {
  const { member, shares } = request as { member: string; shares: number }
  const input = { worker: member, shares }
  return [done(op, await single(open, reach)(input, deps))]
}
