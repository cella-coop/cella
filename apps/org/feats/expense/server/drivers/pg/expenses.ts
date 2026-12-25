import { whole, type Db } from '@cella/org-db'
import type { Evolved } from '../../../shared/models/expense.ts'
import type { By, Expenses, Open } from '../../ports/index.ts'
import { categories } from './expense.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// An expense's columns as evolve holds them, but its label and receipt.
const columns = `e.circle, e.id, e.member, to_char(e.day, 'YYYY-MM-DD') AS day, e.category, e.currency,
  cella.minor(e.net)::text AS net, cella.minor(e.vat)::text AS vat, e.levies, e.status,
  to_char(e.submitted, 'YYYY-MM-DD') AS submitted, to_char(e.decided, 'YYYY-MM-DD') AS decided, e.decider,
  to_char(e.reimbursed, 'YYYY-MM-DD') AS reimbursed`

type Loaded = Omit<Evolved, 'net' | 'vat' | 'label' | 'receipt'> & { net: string; vat: string | null }

// The Expenses port over `expense.expense`, on the reader's connection for
// a load and on a write's transaction for the rest.
export const postgres: Open = (tx: Db): Expenses => ({
  // The number as the id column's DEFAULT makes it.
  async claim(circle) {
    const { rows } = await tx.query<{ expense: string; circle: string; currency: string } & By>(
      `SELECT 'ex-' || to_char(nextval('expense.number'), 'FM9999999999999990000') AS expense,
         coalesce($1, circle.assembly()) AS circle, cella.base() AS currency, ${by}`,
      [circle],
    )
    const { actor, today, ...claim } = rows[0]
    return { ...claim, by: { actor, today } }
  },

  // Under the row-level policies of whoever the connection reads as, so an
  // expense its reader cannot read is none.
  async load(expense) {
    const { rows } = await tx.query<Loaded>(`SELECT ${columns} FROM expense.expense e WHERE e.id = $1`, [expense])
    const e = rows[0]
    return e ? { ...e, net: whole(e.net), vat: whole(e.vat, true), label: { commitment: null, n: 0 }, receipt: null } : null
  },

  async by() {
    const { rows } = await tx.query<By>(`SELECT ${by}`)
    return rows[0]
  },

  async levying() {
    const { rows } = await tx.query<{ at: string }>('SELECT coalesce(subdivision, country) AS at FROM cella.jurisdiction')
    return rows[0].at
  },

  categories: () => categories(tx),

  async append(next, from, words) {
    if (from === null) {
      const { rowCount } = await tx.query(
        `INSERT INTO expense.expense (circle, id, member, day, label, category, currency, net, vat, levies, receipt)
         VALUES ($1, $2, $3, $4, $5, $6, $7, cella.amount($8), cella.amount($9), $10::jsonb, $11)`,
        [next.circle, next.id, next.member, next.day, words?.label, next.category, next.currency, next.net, next.vat,
          next.levies && JSON.stringify(next.levies), words?.receipt ?? null],
      )
      return rowCount === 1
    }
    const { rowCount } = await tx.query(
      `UPDATE expense.expense SET status = $2, submitted = $3, decided = $4, decider = $5, reimbursed = $6
       WHERE id = $1 AND status = $7`,
      [next.id, next.status, next.submitted, next.decided, next.decider, next.reimbursed, from],
    )
    return rowCount === 1
  },

  async edit(next, words) {
    const { rowCount } = await tx.query(
      `UPDATE expense.expense SET day = $2, label = $3, category = $4, net = cella.amount($5), vat = cella.amount($6), levies = $7, receipt = $8
       WHERE id = $1 AND status = 'draft'`,
      [next.id, next.day, words.label, next.category, next.net, next.vat, next.levies && JSON.stringify(next.levies), words.receipt],
    )
    return rowCount === 1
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
