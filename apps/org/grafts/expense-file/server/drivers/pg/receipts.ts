import type { Db } from '@cella/org-db'
import type { Linked } from '../../../shared/models/evolve.ts'
import type { By, Claimed, Open, Receipts } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// The Receipts port over `expense_file.receipt`, on a write's transaction.
export const postgres: Open = (tx: Db): Receipts => ({
  async load(expense) {
    const { rows } = await tx.query<{ e: Claimed | null; linked: Linked[] } & By>(
      `SELECT (SELECT row_to_json(r) FROM (SELECT e.circle, e.id, e.member, e.status FROM expense.expense e WHERE e.id = $1) r) AS e,
         coalesce((SELECT json_agg(json_build_object('expense', x.expense, 'file', x.file)) FROM expense_file.receipt x WHERE x.expense = $1), '[]') AS linked,
         ${by}`,
      [expense],
    )
    const { e, linked, actor, today } = rows[0]
    return { expense: e, linked: new Map(linked.map((l) => [l.file, l])), by: { actor, today } }
  },

  async append(next) {
    await tx.query('INSERT INTO expense_file.receipt (expense, file) VALUES ($1, $2)', [next.expense, next.file])
  },
})
