import type { Outcome } from '@cella/org-actions'
import { write, type Deps } from '@cella/org-db'
import type { Link, actions } from '../models/actions.ts'

const op = 'invoice-project:invoice:link' satisfies keyof typeof actions

// Names the project an invoice bills; naming another moves it. The
// graft's trigger refuses an invoice or a project that does not exist. The
// payload names the invoice's circle, which the guards read.
export async function link(input: Link, deps: Deps): Promise<Outcome<(typeof actions)[typeof op], Link & { circle: string }>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      await tx.query(
        `INSERT INTO invoice_project.charge (invoice, project) VALUES ($1, $2)
         ON CONFLICT (invoice) DO UPDATE SET project = excluded.project`,
        [input.invoice, input.project],
      )
      const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM invoice.invoice WHERE id = $1', [input.invoice])
      return { ...input, circle: rows[0]?.circle ?? '' }
    },
    payload: (v) => ({ ...v }),
  })
}
