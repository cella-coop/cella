import type { Outcome } from '@cella/org-actions'
import { write, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Send, Sent } from '../../shared/models/invoice.ts'
import type { Open } from '../ports/index.ts'

const op = 'invoice:invoice:send' satisfies keyof typeof actions

// Marks the invoice sent on the verdict date. Sending twice keeps the first
// date; a voided invoice is not sent, and the send does nothing.
export async function send(input: Send, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Sent>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => ({ invoice: input.invoice, sent: await open(tx).send(input.invoice) }),
    payload: (v) => ({ ...v }),
  })
}
