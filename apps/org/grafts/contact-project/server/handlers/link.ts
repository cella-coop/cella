import type { Outcome } from '@cella/org-actions'
import { write, type Deps } from '@cella/org-db'
import type { Link, actions } from '../../shared/models/actions.ts'
import type { Open } from '../ports/index.ts'

const op = 'contact-project:project:link' satisfies keyof typeof actions

// Links a project to the contact it is for; linking again moves it. The
// graft's trigger refuses a project or a contact that does not exist. The
// payload names the project's circle, which the guard reads the
// manage-project mandate's scope against.
export async function link(input: Link, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Link & { circle?: string }>> {
  return write(deps, {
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
}
