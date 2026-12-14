import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/actions.ts'
import type { Marked, Read } from '../../shared/models/reading.ts'
import type { Open } from '../ports/index.ts'

const op = 'document-membership:version:read' satisfies keyof typeof actions

// One version marked read by the member, on the verdict date; marking it
// again keeps the first day. `document_membership.reads` refuses anyone's
// but the actor's own, and a version that does not exist, which is
// refused in its words before anything is written. The payload names the
// version's circle, which the guards read.
export const reading = (input: Read, open: Open): Write<Marked & { circle: string }> => ({
  op,
  request: input,
  state: async (tx) => {
    const port = open(tx)
    const circle = await port.circleOf(input.version)
    if (!circle) {
      throw refusal(`no version ${input.version}`, 'name a version the coop adopted')
    }
    return { ...input, read: await port.read(input.version, input.member), circle }
  },
  payload: (v) => ({ ...v }),
})

// Marks versions read, each item alone, as its label declares.
export async function read(items: readonly Read[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Marked & { circle: string }>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => reading(i, open)))
}
