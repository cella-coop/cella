import type { Outcome } from '@cella/org-actions'
import { write, type Deps } from '@cella/org-db'
import type { Link, actions } from '../../shared/models/actions.ts'
import type { Open } from '../ports/index.ts'

const op = 'invoice-project:invoice:link' satisfies keyof typeof actions

// Names the project an invoice bills; naming another moves it. The
// graft's trigger refuses an invoice or a project that does not exist. The
// payload names the invoice's circle, which the guards read.
export async function link(input: Link, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Link & { circle?: string }>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const charges = open(tx)
      await charges.link(input.invoice, input.project)
      const circle = await charges.circle(input.invoice)
      return { ...input, ...(circle === undefined ? {} : { circle }) }
    },
    payload: (v) => ({ ...v }),
  })
}
