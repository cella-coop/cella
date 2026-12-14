import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Marked, Read } from '../../shared/models/reading.ts'
import type { Open } from '../ports/index.ts'

const op = 'document-membership:version:read' satisfies keyof typeof actions

// Marks a version read by the member, on the verdict date; marking it
// again keeps the first day. `document_membership.reads` refuses anyone's but
// the actor's own, and a version that does not exist, which is refused in
// its words before anything is written. The payload names the version's
// circle, which the guards read.
export async function read(input: Read, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Marked & { circle: string }>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const port = open(tx)
      const circle = await port.circleOf(input.version)
      if (!circle) {
        throw refusal(`no version ${input.version}`)
      }
      return { ...input, read: await port.read(input.version, input.member), circle }
    },
    payload: (v) => ({ ...v }),
  })
}
