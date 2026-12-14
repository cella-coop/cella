import type { Outcome } from '@cella/org-actions'
import { write, type Deps } from '@cella/org-db'
import type { Link, actions } from '../../shared/models/actions.ts'
import type { Open } from '../ports/index.ts'

const op = 'contact-invoice:billing:link' satisfies keyof typeof actions

// Links an invoice to the contact it bills; linking again moves it. The
// graft's trigger refuses an invoice or a contact that does not exist. The
// payload names the invoice's circle, which the guards read.
export async function link(input: Link, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Link & { circle?: string }>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const billings = open(tx)
      await billings.link(input.invoice, input.contact)
      const circle = await billings.circle(input.invoice)
      return { ...input, ...(circle === undefined ? {} : { circle }) }
    },
    payload: (v) => ({ ...v }),
  })
}
