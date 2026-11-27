import type { Db } from '@cella/org-db'
import type { Expenses, Open } from '../../ports/index.ts'

// What each move sets besides its status: the day it is taken, and a
// decision's decider, `$2`.
const sets = {
  submitted: `submitted = cella.verdict_date()`,
  approved: `decided = cella.verdict_date(), decider = $2`,
  refused: `decided = cella.verdict_date(), decider = $2`,
  reimbursed: `reimbursed = cella.verdict_date()`,
} as const

// The Expenses port over `expense.expense`, on a write's transaction.
export const postgres: Open = (tx: Db): Expenses => ({
  async capture(input) {
    const { rows } = await tx.query<{ id: string; circle: string; currency: string; net: string; vat: string | null; total: string }>(
      `INSERT INTO expense.expense AS e (member, day, label, category, net, vat, receipt, circle)
       VALUES ($1, $2, $3, $4, cella.amount($5), cella.amount($6), $7, coalesce($8, circle.assembly()))
       RETURNING e.id, e.circle, e.currency, cella.minor(e.net) AS net, cella.minor(e.vat) AS vat, expense.total(e) AS total`,
      [input.member, input.day, input.label, input.category, input.net, input.vat, input.receipt, input.circle ?? null],
    )
    const r = rows[0]
    return {
      expense: r.id, circle: r.circle, member: input.member, day: input.day, category: input.category, currency: r.currency,
      net: Number(r.net), vat: r.vat === null ? null : Number(r.vat), amount: Number(r.total),
    }
  },

  async move(expense, to, decider) {
    const { rows } = await tx.query<{ circle: string; currency: string; total: string; day: string }>(
      `UPDATE expense.expense AS e SET status = '${to}', ${sets[to]} WHERE e.id = $1
       RETURNING e.circle, e.currency, expense.total(e) AS total, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS day`,
      sets[to].includes('$2') ? [expense, decider] : [expense],
    )
    return { expense, circle: rows[0]?.circle ?? '', currency: rows[0]?.currency ?? '', amount: Number(rows[0]?.total ?? 0), day: rows[0]?.day ?? '' }
  },

  async lock(expense) {
    const { rows } = await tx.query<{ replaced: string }>(
      `SELECT coalesce(encode(sha256(body), 'hex'), '') AS replaced FROM expense.expense WHERE id = $1 FOR UPDATE`,
      [expense],
    )
    return rows[0]?.replaced ?? ''
  },

  async save(expense, snapshot) {
    const { rows } = await tx.query<{ circle: string; snapshot: unknown }>(
      `UPDATE expense.expense SET body = $2 WHERE id = $1 RETURNING circle, cella.body_logged('expense.expense', 'id', id::text, body) AS snapshot`,
      [expense, snapshot],
    )
    return rows[0] ?? null
  },
})
