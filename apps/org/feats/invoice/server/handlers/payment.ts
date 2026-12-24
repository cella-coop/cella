import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { Paid, Payment } from '../../shared/models/invoice.ts'
import type { Open } from '../ports/index.ts'
import { judge, loading, type Loaded } from './decided.ts'

const op = 'invoice:invoice:payment' satisfies keyof typeof actions

// Records money received, with a receipt: the invoice loaded as its
// reader, which a payment, a row of its own, leaves as evolve holds it,
// and the payment appended. What it reads of the invoice, its currency
// and circle, no write changes, so it has no version to append over. A
// bank reference already recorded for the invoice merges: the payment
// stands once, and `merged` says so. Nothing is refused for paying too
// much; `invoice.standing` reads the excess as a credit owed to the
// client. The payload names the invoice's circle, read from it, which the
// guards read; a payment of no invoice, or of a voided one, is refused in
// the words of its guards, and one in another currency than its invoice's
// before anything is written, as its fold refuses it.
export const paying = (input: Payment, open: Open): Write<Paid, Loaded> => {
  let receipt: number | null = null
  let currency: string | null = null
  return {
    op,
    request: input,
    load: loading(input.invoice, open),
    state: async (tx, _, { s, circle }) => {
      const port = open(tx)
      judge(op, s, await port.by())
      if (input.currency != null && input.currency !== s.currency) {
        throw refusal(`${input.invoice} is owed in ${s.currency}, and this payment is in ${input.currency}`, `record it in ${s.currency}`)
      }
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
// only when its invoice was voided, or when what it posts is, as into a
// closed period. Each item of a call stands alone, a bank reference
// repeated in it merging into the first.
export async function payment(items: readonly Payment[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Paid>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => paying(i, open)))
}
