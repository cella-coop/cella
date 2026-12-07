import { whole, type Db } from '@cella/org-db'
import { priced } from '@cella/org-vat'
import type { Invoices, Open, Priced } from '../../ports/index.ts'

// The Invoices port over `invoice.invoice`, `invoice.line` and
// `invoice.payment`, on a write's transaction.
export const postgres: Open = (tx: Db): Invoices => ({
  // Spends the series' next number (`invoice.spend`) and issues the
  // invoice and its lines in one statement, on the verdict date, its
  // amounts computed in SQL from its lines by the VAT core library's
  // `priced`, as a bill's are, and the seller kept as the coop's
  // particulars name it then (`invoice.seller`).
  async issue(input) {
    const { rows } = await tx.query<{ id: string; issued: string; currency: string; net: string; vat: string | null; total: string; due: string; seller: unknown; priced: Priced[] }>(
      `WITH spent AS (SELECT invoice.spend($1) AS number),
       lines AS (${priced('$5')}),
       sums AS (SELECT sum(amount)::bigint AS net, sum(vat)::bigint AS vat FROM lines),
       made AS (
         INSERT INTO invoice.invoice (id, series, number, issued, due, bill_to, bill_address, label, net, vat, total)
         SELECT invoice.number_id($1, spent.number), $1, spent.number, cella.verdict_date(),
                coalesce($4::date, cella.verdict_date() + 30), $2, $6, $3,
                cella.amount(sums.net), CASE WHEN sums.vat > 0 THEN cella.amount(sums.vat) END,
                cella.amount(sums.net + sums.vat)
         FROM spent, sums
         RETURNING id, issued, due, seller, currency, net, vat, total
       ),
       lined AS (
         INSERT INTO invoice.line (invoice, n, description, quantity, unit_price, amount, vat_rate)
         SELECT made.id, lines.n, lines.description, lines.quantity, cella.amount(lines.unit_price),
                cella.amount(lines.amount), lines.vat_rate
         FROM made, lines
         RETURNING n, description, quantity, unit_price, amount, vat_rate
       )
       SELECT id, to_char(issued, 'YYYY-MM-DD') AS issued, to_char(due, 'YYYY-MM-DD') AS due, seller, currency,
              cella.minor(net) AS net, cella.minor(vat) AS vat, cella.minor(total) AS total,
              (SELECT jsonb_agg(jsonb_build_object('n', l.n, 'description', l.description, 'quantity', l.quantity::text,
                 'unit_price', cella.minor(l.unit_price), 'amount', cella.minor(l.amount), 'vat_rate', l.vat_rate::text) ORDER BY l.n)
               FROM lined l) AS priced
       FROM made`,
      [input.series, input.bill_to, input.label, input.due ?? null, JSON.stringify(input.lines), input.bill_address],
    )
    const r = rows[0]
    return {
      issued: { invoice: r.id, issued: r.issued, currency: r.currency, net: whole(r.net), vat: whole(r.vat, true), total: whole(r.total) },
      made: { due: r.due, seller: r.seller, priced: r.priced },
    }
  },

  async send(invoice) {
    const { rows } = await tx.query<{ sent: string }>(
      `UPDATE invoice.invoice SET sent = coalesce(sent, cella.verdict_date())
       WHERE id = $1 AND voided IS NULL
       RETURNING to_char(sent, 'YYYY-MM-DD') AS sent`,
      [invoice],
    )
    return rows[0]?.sent ?? null
  },

  // The invoice's currency, then the payment with a receipt
  // (`cella.receipt`); a reference already recorded inserts nothing, and is
  // read as recorded before.
  async receive(input) {
    const currency = (await tx.query<{ currency: string }>('SELECT currency FROM invoice.invoice WHERE id = $1', [input.invoice])).rows[0]?.currency ?? null
    const fresh = await tx.query<{ id: string; receipt: string }>(
      `INSERT INTO invoice.payment (invoice, receipt, at, amount, method, reference)
       VALUES ($1, cella.receipt(), $2, cella.amount($3), $4, $5)
       ON CONFLICT (invoice, reference) DO NOTHING
       RETURNING id, receipt`,
      [input.invoice, input.at, input.amount, input.method ?? 'transfer', input.reference],
    )
    if (fresh.rows.length) {
      return {
        paid: { invoice: input.invoice, payment: Number(fresh.rows[0].id), at: input.at, merged: false },
        currency,
        receipt: Number(fresh.rows[0].receipt),
      }
    }
    const { rows } = await tx.query<{ id: string; at: string }>(
      `SELECT id, to_char(at, 'YYYY-MM-DD') AS at FROM invoice.payment WHERE invoice = $1 AND reference = $2`,
      [input.invoice, input.reference],
    )
    return { paid: { invoice: input.invoice, payment: Number(rows[0].id), at: rows[0].at, merged: true }, currency, receipt: null }
  },

  async void(invoice, reason) {
    const { rows } = await tx.query<{ voided: string }>(
      `UPDATE invoice.invoice SET voided = cella.verdict_date(), reason = $2
       WHERE id = $1
       RETURNING to_char(voided, 'YYYY-MM-DD') AS voided`,
      [invoice, reason],
    )
    return rows[0]?.voided ?? ''
  },

  async circle(invoice) {
    const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM invoice.invoice WHERE id = $1', [invoice])
    return rows[0]?.circle ?? null
  },

  async lock(invoice) {
    const { rows } = await tx.query<{ replaced: string }>(
      `SELECT coalesce(encode(sha256(body), 'hex'), '') AS replaced FROM invoice.invoice WHERE id = $1 FOR UPDATE`,
      [invoice],
    )
    return rows[0]?.replaced ?? ''
  },

  async save(invoice, snapshot) {
    const { rows } = await tx.query<{ circle: string; snapshot: unknown }>(
      `UPDATE invoice.invoice SET body = $2 WHERE id = $1 RETURNING circle, cella.body_logged('invoice.invoice', 'id', id::text, body) AS snapshot`,
      [invoice, snapshot],
    )
    return rows[0] ?? null
  },
})
