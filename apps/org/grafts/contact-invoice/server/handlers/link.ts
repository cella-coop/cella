import { atomic, call, type Called, type Deps, type Write } from '@cella/org-db'
import { actions, type Link } from '../../shared/models/actions.ts'
import type { Open } from '../ports/index.ts'

const op = 'contact-invoice:billing:link' satisfies keyof typeof actions

// One invoice's link to the contact it bills; linking again moves it.
// The graft's trigger refuses an invoice or a contact that does not
// exist. The payload names the invoice's circle, which the guards read.
export const linking = (input: Link, open: Open): Write<Link & { circle?: string }> => ({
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

// Links invoices to the contacts they bill, each item alone, as its
// label declares; an invoice named twice in a call ends linked as its
// later item says.
export async function link(items: readonly Link[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Link & { circle?: string }>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => linking(i, open)))
}
