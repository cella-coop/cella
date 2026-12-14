import type { Outcome } from '@cella/org-actions'
import { personal, refusal, write, type Deps, type Write } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Void, Voided } from '../../shared/models/invoice.ts'
import type { Open } from '../ports/index.ts'
import { decided, moved, pending, there, version } from './decided.ts'

const op = 'invoice:invoice:void' satisfies keyof typeof actions

// Voids the invoice on the verdict date: loaded, evolved by the void,
// judged by the rules, and appended only where the invoice is still sent
// and voided as it was loaded, its version. One voided already is
// refused before evolve's step would throw, in `invoice.voided_once`'s
// words. Ordered against its payments: `invoice.voids` refuses it once
// any payment was received. The payload names the invoice's circle, read
// from it, which the guards read; a void of no invoice is refused in the
// words of its guards.
export const voiding = (input: Void, open: Open): Write<Voided> => ({
  op,
  request: input,
  state: async (tx) => {
    const port = open(tx)
    const loaded = await port.load(input.invoice)
    const { s, circle } = there(loaded, input.invoice)
    if (s.voided) {
      throw refusal(`${s.id} was voided on ${s.voided}`)
    }
    const next = decided(op, s, { invoice: s.id, voided: loaded.by.today, reason: pending }, loaded.by)
    if (!(await port.append(next, version(s), { reason: input.reason }))) {
      throw moved(s)
    }
    return { invoice: s.id, voided: next.voided ?? loaded.by.today, circle }
  },
  // The reason is free text, which may name a person: the log keeps its
  // commitment and the vault its value.
  payload: (v) => ({ ...v, reason: personal('invoice.invoice.reason', v.invoice, input.reason) }),
})

// `void` is a keyword, so the handler is `annul`; the write is still void.
export async function annul(input: Void, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Voided>> {
  return write(deps, voiding(input, open))
}
