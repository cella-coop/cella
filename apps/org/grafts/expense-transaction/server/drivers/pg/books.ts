import type { Db } from '@cella/org-db'
import type { Link } from '../../../shared/models/evolve.ts'
import type { Books, By, Open, Row } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// The Books port over `expense_transaction.*`, on a write's transaction.
export const postgres: Open = (tx: Db): Books => ({
  async load(expense, event) {
    const { rows } = await tx.query<{ lines: Row[]; currency: string; linked: Link[] } & By>(
      `SELECT coalesce((SELECT json_agg(json_build_object('account', l.account, 'side', l.side, 'cents', l.cents::text) ORDER BY l.n)
                        FROM expense_transaction.lines($1, $2) WITH ORDINALITY l (account, side, cents, n)), '[]') AS lines,
         (SELECT e.currency FROM expense.expense e WHERE e.id = $1) AS currency,
         coalesce((SELECT json_agg(json_build_object('entry', p.entry, 'expense', p.expense, 'event', p.event))
                   FROM expense_transaction.posting p WHERE p.expense = $1), '[]') AS linked,
         ${by}`,
      [expense, event],
    )
    const { lines, currency, linked, actor, today } = rows[0]
    return { lines, currency, linked: new Map(linked.map((l) => [l.entry, l])), by: { actor, today } }
  },

  async append(next) {
    const { rowCount } = await tx.query(
      `INSERT INTO expense_transaction.posting (entry, expense, event) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
      [next.entry, next.expense, next.event],
    )
    return rowCount === 1
  },
})
