import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Rebill } from '../../shared/models/rebill.ts'
import type { Open } from '../ports/index.ts'

const op = 'expense-project:expense:rebill' satisfies keyof typeof actions

// Files an expense under the project it was spent for, replacing any
// project it was under. `expense_project.files` checks it is the actor's
// own, still open, and the project live; an expense that does not exist
// is refused in its words before anything is written. The payload names
// the expense's circle, which the guards read.
export async function rebill(input: Rebill, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Rebill & { circle: string }>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const rebills = open(tx)
      const circle = await rebills.circle(input.expense)
      if (circle === undefined) {
        throw refusal(`no expense ${input.expense}`)
      }
      await rebills.rebill(input.expense, input.project)
      return { ...input, circle }
    },
    payload: (v) => ({ ...v }),
  })
}
