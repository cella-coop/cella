import type { Outcome } from '@cella/org-actions'
import { write, type Deps } from '@cella/org-db'
import type { Link, actions } from '../models/actions.ts'

const op = 'contact-invoice:billing:link' satisfies keyof typeof actions

// Links an invoice to the contact it bills; linking again moves it. The
// graft's trigger refuses an invoice or a contact that does not exist. The
// payload names the invoice's circle, which the guards read.
export async function link(input: Link, deps: Deps): Promise<Outcome<(typeof actions)[typeof op], Link & { circle: string }>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      await tx.query(
        `INSERT INTO contact_invoice.billing (invoice, contact) VALUES ($1, $2)
         ON CONFLICT (invoice) DO UPDATE SET contact = excluded.contact`,
        [input.invoice, input.contact],
      )
      const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM invoice.invoice WHERE id = $1', [input.invoice])
      return { ...input, circle: rows[0]?.circle ?? '' }
    },
    payload: (v) => ({ ...v }),
  })
}
