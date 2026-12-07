import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Deps, type Write } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Paid, Payment } from '../../shared/models/invoice.ts'
import type { Open } from '../ports/index.ts'

const op = 'invoice:invoice:payment' satisfies keyof typeof actions

// Records money received, with a receipt. A bank reference already recorded
// for the invoice merges: the payment stands once, and `merged` says so.
// Nothing is refused for paying too much; `invoice.standing` reads the
// excess as a credit owed to the client. The payload names the
// invoice's circle, read from it, which the guards read; a payment of no
// invoice is refused in the words of its guards.
export const paying = (input: Payment, open: Open): Write<Paid> => {
  let receipt: number | null = null
  let currency: string | null = null
  return {
    op,
    request: input,
    state: async (tx) => {
      const invoices = open(tx)
      const circle = await invoices.circle(input.invoice)
      if (!circle) {
        throw refusal(`no invoice ${input.invoice}`)
      }
      const received = await invoices.receive(input)
      currency = received.currency
      receipt = received.receipt
      return { ...received.paid, circle }
    },
    // The payment as its fold records it again, its method, the bank's
    // reference and its receipt among it, and its amount in its invoice's
    // currency, which the entry names.
    payload: (v) => ({
      ...v, currency, amount: input.amount, method: input.method ?? 'transfer', reference: input.reference, ...(v.merged ? {} : { receipt }),
    }),
  }
}

// Confluent: payments add up in any order. At rung 1 a payment is refused
// only when what it posts is, as into a closed period.
export async function payment(input: Payment, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Paid>> {
  return write(deps, paying(input, open))
}
