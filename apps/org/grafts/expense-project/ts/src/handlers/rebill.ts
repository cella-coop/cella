import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Deps } from '@cella/org-db'
import type { actions } from '../models/actions.ts'
import type { Rebill } from '../models/rebill.ts'

const op = 'expense-project:expense:rebill' satisfies keyof typeof actions

// Files an expense under the project it was spent for, replacing any
// project it was under. `expense_project.files` checks it is the actor's
// own, still open, and the project live; an expense that does not exist
// is refused in its words before anything is written. The payload names
// the expense's circle, which the guards read.
export async function rebill(input: Rebill, deps: Deps): Promise<Outcome<(typeof actions)[typeof op], Rebill & { circle: string }>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM expense.expense WHERE id = $1', [input.expense])
      if (!rows[0]) {
        throw refusal(`no expense ${input.expense}`)
      }
      await tx.query(
        `INSERT INTO expense_project.rebill (expense, project) VALUES ($1, $2)
         ON CONFLICT (expense) DO UPDATE SET project = excluded.project`,
        [input.expense, input.project],
      )
      return { ...input, circle: rows[0].circle }
    },
    payload: (v) => ({ ...v }),
  })
}
