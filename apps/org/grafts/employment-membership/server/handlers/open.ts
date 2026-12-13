import type { Outcome } from '@cella/org-actions'
import { done, refusal, write, type Deps, type Done } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Open, Opened } from '../../shared/models/path.ts'
import type { OpenCandidacies } from '../ports/index.ts'

const op = 'employment-membership:candidacy:open' satisfies keyof typeof actions

// Opens the worker's own candidacy on the verdict date, the day they
// applied: their probation from their hire to the day before, and the
// shares they will subscribe. `employment_membership.opens` refuses one
// for someone else, for a member, or for one who has not applied that
// day; one for someone not yet working, or no worker at all, is refused
// before the notary in the handler's words, and a second by the
// candidacy's key. It names the worker's circle, which the guards read.
// It reaches the database only through the Candidacies port, which
// `reach` opens on the write's transaction; the api hands it the pg
// driver.
export async function open(input: Open, deps: Deps, reach: OpenCandidacies): Promise<Outcome<(typeof actions)[typeof op], Opened & { circle: string }>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const opened = await reach(tx).open(input)
      if (!opened) {
        throw refusal('the candidacy names no worker yet: a candidacy runs from a hire')
      }
      return opened
    },
    payload: (v) => ({ ...v }),
  })
}

// What follows an application: the applicant's candidacy, opened by
// `open` as their own write, signed by them by the same right, pledging
// the shares their application did.
export async function opened(request: unknown, deps: Deps, reach: OpenCandidacies): Promise<Done[]> {
  const { member, shares } = request as { member: string; shares: number }
  const input = { worker: member, shares }
  return [done('employment-membership:candidacy:open', await open(input, deps, reach))]
}
