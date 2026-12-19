import type { Db } from '@cella/org-db'
import type { Linked } from '../../../shared/models/evolve.ts'
import type { By, Claimed, Open, Receipts } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// The Receipts port over `expense_file.receipt`, on the reader's
// connection for the expense an attachment loads and on a write's
// transaction for the rest.
export const postgres: Open = (tx: Db): Receipts => ({
  // Through the joined feat's published query, under the row-level policies
  // of whoever the connection reads as, so an expense they cannot read is
  // none.
  async expense(expense) {
    const { rows } = await tx.query<Claimed>('SELECT e.circle, e.id, e.member, e.status FROM expense.readable e WHERE e.id = $1', [expense])
    return rows[0] ?? null
  },

  async load(expense) {
    const { rows } = await tx.query<{ linked: Linked[] } & By>(
      `SELECT coalesce((SELECT json_agg(json_build_object('expense', x.expense, 'file', x.file)) FROM expense_file.receipt x WHERE x.expense = $1), '[]') AS linked,
         ${by}`,
      [expense],
    )
    const { linked, actor, today } = rows[0]
    return { linked: new Map(linked.map((l) => [l.file, l])), by: { actor, today } }
  },

  async append(next) {
    await tx.query('INSERT INTO expense_file.receipt (expense, file) VALUES ($1, $2)', [next.expense, next.file])
  },
})
