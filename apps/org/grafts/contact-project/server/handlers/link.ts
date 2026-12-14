import { atomic, call, type Called, type Deps, type Write } from '@cella/org-db'
import { actions, type Link } from '../../shared/models/actions.ts'
import type { Open } from '../ports/index.ts'

const op = 'contact-project:project:link' satisfies keyof typeof actions

// One project's link to the contact it is for; linking again moves it.
// The graft's trigger refuses a project or a contact that does not exist.
// The payload names the project's circle, which the guard reads the
// manage-project mandate's scope against.
export const linking = (input: Link, open: Open): Write<Link & { circle?: string }> => ({
  op,
  request: input,
  state: async (tx) => {
    const commissions = open(tx)
    await commissions.link(input.project, input.contact)
    const circle = await commissions.circle(input.project)
    return { ...input, ...(circle === undefined ? {} : { circle }) }
  },
  payload: (v) => ({ ...v }),
})

// Links projects to the contacts they are for, each item alone, as its
// label declares; a project named twice in a call ends linked as its
// later item says.
export async function link(items: readonly Link[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Link & { circle?: string }>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => linking(i, open)))
}
