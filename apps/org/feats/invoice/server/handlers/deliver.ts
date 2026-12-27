import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { Deliver, Delivered } from '../../shared/models/invoice.ts'
import type { AccessPoint, Delivery, Open } from '../ports/index.ts'

const op = 'invoice:invoice:deliver' satisfies keyof typeof actions

const unserved = 'this build delivers over no Peppol access point'

// An instant as ISO 8601 writes it, with its offset or `Z`.
const instant = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/

// What a receipt loads: the delivery the send asked, and the receipt the
// access point holds of its message.
type Receiving = Delivery & { received: string }

// Records an access point's receipt of a send's message (index.md,
// "Delivery"): the delivery the send asked, loaded as its reader by the
// message's key, and its receipt as the access point the build binds
// holds it, never as a caller says it; refused where the build binds no
// access point, no send of the invoice asked the delivery, another access
// point was asked it, or the access point holds no receipt of it, or one
// naming no instant. Its receipt is set where it holds none, the first
// kept, to the second. A send writes it once its own write has committed
// and its message was delivered, naming the send's entry it follows
// (`Deps.cause`). The payload names the receipt the access point holds,
// and the invoice's circle, read from its delivery, which the guards
// read; the answer, the receipt kept.
export function receiving(input: Deliver, open: Open, access: AccessPoint | null): Write<Delivered, Receiving> {
  // The receipt the access point answered, which the entry keeps.
  let said = ''
  return {
    op,
    request: input,
    load: async (db) => {
      if (!access) {
        throw refusal(unserved, 'Send the invoice without a Peppol address, and deliver its UBL another way.')
      }
      const asked = await open(db).delivery(input.key)
      if (!asked || asked.invoice !== input.invoice) {
        throw refusal(`no delivery ${input.key} of ${input.invoice}`, 'Name a delivery a send of the invoice asked.')
      }
      if (asked.access !== access.name) {
        throw refusal(`${input.key} was asked of the access point ${asked.access}, and this build delivers over ${access.name}`, 'Record its receipt where the access point it was asked of is bound.')
      }
      const held = await access.receipt(input.key)
      if (!held) {
        throw refusal(`the access point ${access.name} holds no receipt of ${input.key}`, 'Send the invoice again, which delivers it.')
      }
      if (!instant.test(held.at) || Number.isNaN(Date.parse(held.at))) {
        throw refusal(`the access point ${access.name} answers ${held.at}, no instant`, 'Check the access point, then send the invoice again.')
      }
      return { ...asked, received: held.at }
    },
    state: async (tx, _, { circle, received }) => {
      said = received
      const at = await open(tx).acknowledge(input.key, received)
      if (at === null) {
        throw refusal(`no delivery ${input.key} of ${input.invoice}`, 'Name a delivery a send of the invoice asked.')
      }
      return { invoice: input.invoice, key: input.key, at, circle }
    },
    payload: ({ invoice, key, circle }) => ({ invoice, key, at: said, circle }),
  }
}

// Confluent: a receipt recorded twice keeps the first, so each item of a
// call stands alone.
export async function deliver(items: readonly Deliver[], deps: Deps, open: Open, o: { atomic?: boolean } = {}, access: AccessPoint | null = null): Promise<Called<Delivered>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => receiving(i, open, access)))
}
