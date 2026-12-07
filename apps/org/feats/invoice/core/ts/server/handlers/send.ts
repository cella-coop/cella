import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Send, Sent } from '../../shared/models/invoice.ts'
import type { Open } from '../ports/index.ts'

const op = 'invoice:invoice:send' satisfies keyof typeof actions

// Marks the invoice sent on the verdict date. Sending twice keeps the first
// date; a voided invoice is not sent, and the send does nothing. The
// payload names the invoice's circle, read from it, which the guards
// read; a send of no invoice is refused in the words of its guards.
export async function send(input: Send, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Sent>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const invoices = open(tx)
      const circle = await invoices.circle(input.invoice)
      if (!circle) {
        throw refusal(`no invoice ${input.invoice}`)
      }
      return { invoice: input.invoice, sent: await invoices.send(input.invoice), circle }
    },
    payload: (v) => ({ ...v }),
  })
}
