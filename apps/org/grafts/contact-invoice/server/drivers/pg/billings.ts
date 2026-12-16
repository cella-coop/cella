import type { Db } from '@cella/org-db'
import type { Billing } from '../../../shared/models/evolve.ts'
import type { Billings, By, Held, Open } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// The Billings port over `contact_invoice.billing`, reading the invoice
// and its circle from `invoice.invoice`, on a write's transaction.
export const postgres: Open = (tx: Db): Billings => ({
  async load(invoice) {
    const { rows } = await tx.query<{ i: Held | null; b: Billing | null } & By>(
      `SELECT (SELECT row_to_json(r) FROM (SELECT i.circle, i.id FROM invoice.invoice i WHERE i.id = $1) r) AS i,
         (SELECT row_to_json(r) FROM (SELECT b.invoice, b.contact FROM contact_invoice.billing b WHERE b.invoice = $1) r) AS b,
         ${by}`,
      [invoice],
    )
    const { i, b, actor, today } = rows[0]
    return { invoice: i, billed: b, by: { actor, today } }
  },

  async append(next) {
    await tx.query(
      `INSERT INTO contact_invoice.billing (invoice, contact) VALUES ($1, $2)
       ON CONFLICT (invoice) DO UPDATE SET contact = excluded.contact`,
      [next.invoice, next.contact],
    )
  },
})
