import type { Db } from '@cella/org-db'
import type { Link } from '../../../shared/models/evolve.ts'
import type { Books, By, Open, Row } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// The Books port over `bill_transaction.*`, on a write's transaction.
export const postgres: Open = (tx: Db): Books => ({
  async load(bill, event) {
    const { rows } = await tx.query<{ lines: Row[]; linked: Link[] } & By>(
      `SELECT coalesce((SELECT json_agg(json_build_object('account', l.account, 'side', l.side, 'cents', l.cents::text) ORDER BY l.n)
                        FROM bill_transaction.lines($1, $2) WITH ORDINALITY l (account, side, cents, n)), '[]') AS lines,
         coalesce((SELECT json_agg(json_build_object('entry', p.entry, 'bill', p.bill, 'event', p.event))
                   FROM bill_transaction.posting p WHERE p.bill = $1), '[]') AS linked,
         ${by}`,
      [bill, event],
    )
    const { lines, linked, actor, today } = rows[0]
    return { lines, linked: new Map(linked.map((l) => [l.entry, l])), by: { actor, today } }
  },

  async append(next) {
    const { rowCount } = await tx.query(
      `INSERT INTO bill_transaction.posting (entry, bill, event) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
      [next.entry, next.bill, next.event],
    )
    return rowCount === 1
  },
})
