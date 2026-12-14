import { atomic, call, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/actions.ts'
import type { Paid, Payment } from '../../shared/models/invoice.ts'
import type { Open } from '../ports/index.ts'
import { there } from './decided.ts'

const op = 'invoice:invoice:payment' satisfies keyof typeof actions

// Records money received, with a receipt: the invoice loaded, which a
// payment, a row of its own, leaves as evolve holds it, and the payment
// appended. A bank reference already recorded for the invoice merges: the
// payment stands once, and `merged` says so. Nothing is refused for
// paying too much; `invoice.standing` reads the excess as a credit owed
// to the client. The payload names the invoice's circle, read from it,
// which the guards read; a payment of no invoice is refused in the words
// of its guards.
export const paying = (input: Payment, open: Open): Write<Paid> => {
  let receipt: number | null = null
  let currency: string | null = null
  return {
    op,
    request: input,
    state: async (tx) => {
      const port = open(tx)
      const { s, circle } = there(await port.load(input.invoice), input.invoice)
      currency = s.currency
      const received = await port.receive(input)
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
// only when what it posts is, as into a closed period. Each item of a call
// stands alone, a bank reference repeated in it merging into the first.
export async function payment(items: readonly Payment[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Paid>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => paying(i, open)))
}
