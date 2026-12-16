import type { Db } from '@cella/org-db'
import type { Charge } from '../../../shared/models/evolve.ts'
import type { By, Charges, Held, Open } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// The Charges port over `invoice_project.charge`, reading the invoice
// and its circle from `invoice.invoice`, on a write's transaction.
export const postgres: Open = (tx: Db): Charges => ({
  async load(invoice) {
    const { rows } = await tx.query<{ i: Held | null; c: Charge | null } & By>(
      `SELECT (SELECT row_to_json(r) FROM (SELECT i.circle, i.id FROM invoice.invoice i WHERE i.id = $1) r) AS i,
         (SELECT row_to_json(r) FROM (SELECT c.invoice, c.project FROM invoice_project.charge c WHERE c.invoice = $1) r) AS c,
         ${by}`,
      [invoice],
    )
    const { i, c, actor, today } = rows[0]
    return { invoice: i, charged: c, by: { actor, today } }
  },

  async append(next) {
    await tx.query(
      `INSERT INTO invoice_project.charge (invoice, project) VALUES ($1, $2)
       ON CONFLICT (invoice) DO UPDATE SET project = excluded.project`,
      [next.invoice, next.project],
    )
  },
})
