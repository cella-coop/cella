import type { Db } from '@cella/org-db'
import type { Link } from '../../../shared/models/evolve.ts'
import type { Added, Books, By, Kept, Open, Row } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// The Books port over `payslip_transaction.*`, on a write's transaction.
export const postgres: Open = (tx: Db): Books => ({
  async load(month, event) {
    const { rows } = await tx.query<{ lines: Row[]; linked: Link[] } & By>(
      `SELECT coalesce((SELECT json_agg(json_build_object('account', l.account, 'side', l.side, 'cents', l.cents::text,
                                                           'day', to_char(payslip.after($1) - 1, 'YYYY-MM-DD')) ORDER BY l.n)
                        FROM payslip_transaction.lines($1, $2) WITH ORDINALITY l (account, side, cents, n)), '[]') AS lines,
         coalesce((SELECT json_agg(json_build_object('entry', p.entry, 'month', p.month, 'event', p.event))
                   FROM payslip_transaction.posting p WHERE p.month = $1), '[]') AS linked,
         ${by}`,
      [month, event],
    )
    const { lines, linked, actor, today } = rows[0]
    return { lines, linked: new Map(linked.map((l) => [l.entry, l])), by: { actor, today } }
  },

  async added(month) {
    const { rows } = await tx.query<Added>('SELECT account, side, cents, person, owner FROM payslip_transaction.added($1)', [month])
    return rows
  },

  async append(next) {
    const { rowCount } = await tx.query(
      `INSERT INTO payslip_transaction.posting (entry, month, event) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
      [next.entry, next.month, next.event],
    )
    return rowCount === 1
  },

  async keep(month, entry) {
    const { rows } = await tx.query<Kept>('SELECT field, subject, cents FROM payslip_transaction.keep($1, $2)', [month, entry])
    return rows
  },
})
