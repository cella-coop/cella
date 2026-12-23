import { atomic, call, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { Send, Sent } from '../../shared/models/invoice.ts'
import type { Open } from '../ports/index.ts'
import { decided, loading, moved, version, type Loaded } from './decided.ts'

const op = 'invoice:invoice:send' satisfies keyof typeof actions

// Marks the invoice sent on the verdict date: loaded as its reader,
// evolved by the send, judged by the rules, and appended only where the
// invoice is still sent and voided as it was loaded, its version. Sending
// twice keeps the first date; a voided invoice is not sent, and the send
// appends nothing and returns no day. The payload names the invoice's
// circle, read from it, which the guards read; a send of no invoice is
// refused in the words of its guards.
export const sending = (input: Send, open: Open): Write<Sent, Loaded> => ({
  op,
  request: input,
  load: loading(input.invoice, open),
  state: async (tx, _, { s, circle }) => {
    const port = open(tx)
    const by = await port.by()
    const next = decided(op, s, { invoice: s.id, sent: by.today }, by)
    if (next.sent !== s.sent && !(await port.append(next, version(s), {}))) {
      throw moved(s)
    }
    return { invoice: s.id, sent: s.voided ? null : next.sent, circle }
  },
  payload: (v) => ({ ...v }),
})

// Confluent: sending twice does no harm, so each item of a call stands
// alone.
export async function send(items: readonly Send[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Sent>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => sending(i, open)))
}
