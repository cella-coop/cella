import type { Db } from '@cella/org-db'
import type { Link } from '../../../shared/models/evolve.ts'
import type { Books, By, Open, Row } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// The Books port over `invoice_transaction.*`, on a write's transaction.
export const postgres: Open = (tx: Db): Books => ({
  async load(invoice, event, payment) {
    // A payment's lines are its own, an issue's and a void's the invoice's.
    const lines = event === 'payment' ? 'invoice_transaction.payment_lines($2::bigint)' : 'invoice_transaction.lines($1, $2)'
    const params = event === 'payment' ? [invoice, payment] : [invoice, event]
    const { rows } = await tx.query<{ lines: Row[]; currency: string; linked: (Omit<Link, 'payment'> & { payment: string | null })[] } & By>(
      `SELECT coalesce((SELECT json_agg(json_build_object('account', l.account, 'side', l.side, 'cents', l.cents::text) ORDER BY l.n)
                        FROM ${lines} WITH ORDINALITY l (account, side, cents, n)), '[]') AS lines,
         (SELECT i.currency FROM invoice.billing i WHERE i.id = $1) AS currency,
         coalesce((SELECT json_agg(json_build_object('entry', p.entry, 'invoice', p.invoice, 'event', p.event, 'payment', p.payment::text))
                   FROM invoice_transaction.posting p WHERE p.invoice = $1), '[]') AS linked,
         ${by}`,
      params,
    )
    const { lines: posted, currency, linked, actor, today } = rows[0]
    return {
      lines: posted,
      currency,
      linked: new Map(linked.map((l) => [l.entry, { ...l, payment: l.payment === null ? null : Number(l.payment) }])),
      by: { actor, today },
    }
  },

  async append(next) {
    const { rowCount } = await tx.query(
      `INSERT INTO invoice_transaction.posting (entry, invoice, event, payment) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`,
      [next.entry, next.invoice, next.event, next.payment],
    )
    return rowCount === 1
  },
})
