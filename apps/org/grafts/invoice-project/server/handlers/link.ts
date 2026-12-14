import { atomic, call, type Called, type Deps, type Write } from '@cella/org-db'
import { actions, type Link } from '../../shared/models/actions.ts'
import type { Open } from '../ports/index.ts'

const op = 'invoice-project:invoice:link' satisfies keyof typeof actions

// One invoice's project, the one it bills; naming another moves it. The
// graft's trigger refuses an invoice or a project that does not exist.
// The payload names the invoice's circle, which the guards read.
export const linking = (input: Link, open: Open): Write<Link & { circle?: string }> => ({
  op,
  request: input,
  state: async (tx) => {
    const charges = open(tx)
    await charges.link(input.invoice, input.project)
    const circle = await charges.circle(input.invoice)
    return { ...input, ...(circle === undefined ? {} : { circle }) }
  },
  payload: (v) => ({ ...v }),
})

// Names the projects invoices bill, each item alone, as its label
// declares; an invoice named twice in a call ends charged as its later
// item says.
export async function link(items: readonly Link[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Link & { circle?: string }>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => linking(i, open)))
}
