import type { Outcome } from '@cella/org-actions'
import { write, type Deps } from '@cella/org-db'
import type { actions, Share } from '../../shared/models/actions.ts'
import type { OpenCrews } from '../ports/index.ts'

const op = 'membership-project:project:share' satisfies keyof typeof actions

// Grants a member a share of a project's budget on the verdict date. The
// graft's trigger refuses one beyond what is left of the budget, or to a
// member who is not active. The payload names the project's circle, which
// the guard reads the set-budget mandate's scope against, and the share's
// id, day and currency, the project's, which its fold grants it under. It
// reaches the database only through the Crews port, which `open` opens on
// the write's transaction; the api hands it the pg driver.
export async function share(
  input: Share,
  deps: Deps,
  open: OpenCrews,
): Promise<Outcome<(typeof actions)[typeof op], Share & { circle?: string; currency: string; share: number; granted: string }>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const crews = open(tx)
      const granted = await crews.grant(input)
      const circle = (await crews.circle(input.project)) ?? undefined
      return { ...input, circle, currency: granted.currency, share: Number(granted.id), granted: granted.granted }
    },
    payload: (v) => ({ ...v }),
  })
}
