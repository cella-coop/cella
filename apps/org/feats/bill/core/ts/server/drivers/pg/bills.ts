import { whole, type Db } from '@cella/org-db'
import { priced } from '@cella/org-vat'
import type { Bills, Open, Priced } from '../../ports/index.ts'

// What each move sets besides its status: the day it is taken, and an
// approval's approver, `$2`.
const sets = {
  approved: `status = 'approved', approved = cella.verdict_date(), approver = $2`,
  paid: `status = 'paid', paid = cella.verdict_date()`,
} as const

// The Bills port over `bill.bill` and `bill.line`, on a write's
// transaction.
export const postgres: Open = (tx: Db): Bills => ({
  // The bill and its lines in one statement, its amounts computed in SQL
  // from its lines by the VAT core library's `priced`, as an invoice's
  // are. The same supplier's reference recorded again inserts nothing,
  // and is read as recorded before.
  async record(input, recorder) {
    const { rows } = await tx.query<{ id: string; circle: string; currency: string; net: string; vat: string | null; total: string; issued: string; due: string; priced: Priced[] }>(
      `WITH lines AS (${priced('$7')}),
       sums AS (SELECT sum(amount)::bigint AS net, sum(vat)::bigint AS vat FROM lines),
       made AS (
         INSERT INTO bill.bill (supplier, reference, issued, due, label, category, net, vat, total, recorded, recorder, circle)
         SELECT $1, $2, $3::date, coalesce($4::date, $3::date + 30), $5, $6,
                cella.amount(sums.net), CASE WHEN sums.vat > 0 THEN cella.amount(sums.vat) END,
                cella.amount(sums.net + sums.vat), cella.verdict_date(), $8, coalesce($9, circle.assembly())
         FROM sums
         ON CONFLICT (supplier, reference) DO NOTHING
         RETURNING id, circle, currency, issued, due, net, vat, total
       ),
       lined AS (
         INSERT INTO bill.line (bill, circle, n, description, quantity, unit_price, amount, vat_rate)
         SELECT made.id, made.circle, lines.n, lines.description, lines.quantity, cella.amount(lines.unit_price),
                cella.amount(lines.amount), lines.vat_rate
         FROM made, lines
         RETURNING n, description, quantity, unit_price, amount, vat_rate
       )
       SELECT id, circle, currency, cella.minor(net) AS net, cella.minor(vat) AS vat, cella.minor(total) AS total,
              to_char(issued, 'YYYY-MM-DD') AS issued, to_char(due, 'YYYY-MM-DD') AS due,
              (SELECT jsonb_agg(jsonb_build_object('n', l.n, 'description', l.description, 'quantity', l.quantity::text,
                 'unit_price', cella.minor(l.unit_price), 'amount', cella.minor(l.amount), 'vat_rate', l.vat_rate::text) ORDER BY l.n)
               FROM lined l) AS priced
       FROM made`,
      [input.supplier, input.reference, input.issued, input.due ?? null, input.label, input.category, JSON.stringify(input.lines), recorder, input.circle ?? null],
    )
    const fresh = rows.length > 0
    const r = fresh
      ? rows[0]
      : (
          await tx.query<{ id: string; circle: string; currency: string; net: string; vat: string | null; total: string }>(
            `SELECT id, circle, currency, cella.minor(net) AS net, cella.minor(vat) AS vat, cella.minor(total) AS total
             FROM bill.bill WHERE supplier = $1 AND reference = $2`,
            [input.supplier, input.reference],
          )
        ).rows[0]
    return {
      recorded: { bill: r.id, circle: r.circle, currency: r.currency, net: whole(r.net), vat: whole(r.vat, true), total: whole(r.total), merged: !fresh },
      made: fresh ? { issued: rows[0].issued, due: rows[0].due, priced: rows[0].priced } : null,
    }
  },

  async move(bill, to, approver) {
    const { rows } = await tx.query<{ circle: string; currency: string; total: string; day: string }>(
      `UPDATE bill.bill SET ${sets[to]} WHERE id = $1
       RETURNING circle, currency, cella.minor(total) AS total, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS day`,
      sets[to].includes('$2') ? [bill, approver] : [bill],
    )
    return { bill, circle: rows[0]?.circle ?? '', currency: rows[0]?.currency ?? '', amount: whole(rows[0]?.total ?? 0), day: rows[0]?.day ?? '' }
  },

  async lock(bill) {
    const { rows } = await tx.query<{ replaced: string }>(
      `SELECT coalesce(encode(sha256(body), 'hex'), '') AS replaced FROM bill.bill WHERE id = $1 FOR UPDATE`,
      [bill],
    )
    return rows[0]?.replaced ?? ''
  },

  async save(bill, snapshot) {
    const { rows } = await tx.query<{ circle: string; snapshot: unknown }>(
      `UPDATE bill.bill SET body = $2 WHERE id = $1 RETURNING circle, cella.body_logged('bill.bill', 'id', id::text, body) AS snapshot`,
      [bill, snapshot],
    )
    return rows[0] ?? null
  },
})
