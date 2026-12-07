import type { Outcome } from '@cella/org-actions'
import { personal, refusal, write, type Deps, type Write } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Void, Voided } from '../../shared/models/invoice.ts'
import type { Open } from '../ports/index.ts'

const op = 'invoice:invoice:void' satisfies keyof typeof actions

// Voids the invoice on the verdict date. Ordered against its payments:
// `invoice.voids` refuses it once any payment was received. The payload
// names the invoice's circle, read from it, which the guards read; a
// void of no invoice is refused in the words of its guards.
export const voiding = (input: Void, open: Open): Write<Voided> => ({
  op,
  request: input,
  state: async (tx) => {
    const invoices = open(tx)
    const circle = await invoices.circle(input.invoice)
    if (!circle) {
      throw refusal(`no invoice ${input.invoice}`)
    }
    return { invoice: input.invoice, voided: await invoices.void(input.invoice, input.reason), circle }
  },
  // The reason is free text, which may name a person: the log keeps its
  // commitment and the vault its value.
  payload: (v) => ({ ...v, reason: personal('invoice.invoice.reason', v.invoice, input.reason) }),
})

// `void` is a keyword, so the handler is `annul`; the write is still void.
export async function annul(input: Void, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Voided>> {
  return write(deps, voiding(input, open))
}
