import type { Outcome } from '@cella/org-actions'
import { write, type Deps } from '@cella/org-db'
import type { actions, Share } from '../models/actions.ts'

const op = 'membership-project:project:share' satisfies keyof typeof actions

// Grants a member a share of a project's budget on the verdict date. The
// graft's trigger refuses one beyond what is left of the budget, or to a
// member who is not active. The payload names the project's circle, which
// the guard reads the set-budget mandate's scope against, and the share's
// id, day and currency, the project's, which its fold grants it under.
export async function share(
  input: Share,
  deps: Deps,
): Promise<Outcome<(typeof actions)[typeof op], Share & { circle?: string; currency: string; share: number; granted: string }>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const granted = await tx.query<{ id: string; currency: string; granted: string }>(
        `INSERT INTO membership_project.share (project, member, currency, amount, granted)
         VALUES ($1, $2, coalesce((SELECT p.currency FROM project.project p WHERE p.id = $1), cella.base()), cella.amount($3), cella.verdict_date())
         RETURNING id, currency, to_char(granted, 'YYYY-MM-DD') AS granted`,
        [input.project, input.member, input.amount],
      )
      const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM project.project WHERE id = $1', [input.project])
      return { ...input, circle: rows[0]?.circle, currency: granted.rows[0].currency, share: Number(granted.rows[0].id), granted: granted.rows[0].granted }
    },
    payload: (v) => ({ ...v }),
  })
}
