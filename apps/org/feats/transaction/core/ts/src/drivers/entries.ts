import type { Db } from '@cella/org-db'
import type { Entries, OpenEntries } from '../interfaces/index.ts'

// The Entries port over `transaction.entry` and `transaction.line`, on a
// write's transaction.
export const postgres: OpenEntries = (tx: Db): Entries => ({
  async enter(entry, corrects) {
    const { rows } = await tx.query<{ id: string; receipt: string; currency: string }>(
      `INSERT INTO transaction.entry (date, label, corrects, receipt, currency)
     VALUES ($1, $2, $3, cella.receipt(), coalesce($4, cella.base()))
     RETURNING id, receipt, currency`,
      [entry.date, entry.label, corrects, entry.currency ?? null],
    )
    return rows[0]
  },

  async lines(entry, lines) {
    await tx.query(
      `INSERT INTO transaction.line (entry, n, account, side, amount, person)
     SELECT $1, x.n, x.account, x.side, cella.amount(x.cents), x.person
     FROM ROWS FROM (jsonb_to_recordset($2::jsonb) AS (account text, side text, cents bigint, person text))
       WITH ORDINALITY AS x (account, side, cents, person, n)`,
      [entry, JSON.stringify(lines)],
    )
  },

  async codes(roles) {
    const { rows } = await tx.query<{ role: (typeof roles)[number]; code: string }>(
      'SELECT r AS role, transaction.code(r) AS code FROM unnest($1::text[]) r',
      [roles],
    )
    return rows
  },

  async lock(transaction) {
    const held = await tx.query<{ replaced: string }>(
      `SELECT coalesce(encode(sha256(body), 'hex'), '') AS replaced FROM transaction.entry WHERE id = $1 FOR UPDATE`,
      [transaction],
    )
    return held.rows[0]?.replaced ?? ''
  },

  async save(transaction, snapshot) {
    const { rows } = await tx.query<{ circle: string; snapshot: unknown }>(
      `UPDATE transaction.entry SET body = $2 WHERE id = $1 RETURNING circle, cella.body_logged('transaction.entry', 'id', id::text, body) AS snapshot`,
      [transaction, snapshot],
    )
    return rows[0] ?? null
  },
})
