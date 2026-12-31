import { whole, type Db } from '@cella/org-db'
import { priced } from '@cella/org-vat'
import type { Recorded } from '../../../shared/models/bill.ts'
import type { Evolved } from '../../../shared/models/evolve.ts'
import type { By, Bills, Claim, Open } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// A bill's columns as evolve holds them, its amounts' minor units as
// text, read whole.
const columns = `b.circle, b.id, b.supplier, b.reference, to_char(b.issued, 'YYYY-MM-DD') AS issued,
  to_char(b.due, 'YYYY-MM-DD') AS due, b.label, b.category, b.currency,
  cella.minor(b.net)::text AS net, cella.minor(b.vat)::text AS vat, cella.minor(b.total)::text AS total, b.status,
  to_char(b.recorded, 'YYYY-MM-DD') AS recorded, b.recorder, to_char(b.approved, 'YYYY-MM-DD') AS approved,
  b.approver, to_char(b.paid, 'YYYY-MM-DD') AS paid`

type Figures<T> = Omit<T, 'net' | 'vat' | 'total'> & { net: string; vat: string | null; total: string }
const figures = <T extends { net: number; vat: number | null; total: number }>(r: Figures<T>): T =>
  ({ ...r, net: whole(r.net), vat: whole(r.vat, true), total: whole(r.total) }) as T

// The Bills port over `bill.bill`, `bill.line` and `bill.stacked`, on the reader's
// connection for a load and on a write's transaction for the rest.
export const postgres: Open = (tx: Db): Bills => ({
  // The jurisdiction whose levies a line bears, as the database's record
  // holds it.
  async levying() {
    const { rows } = await tx.query<{ at: string }>('SELECT coalesce(subdivision, country) AS at FROM cella.jurisdiction')
    return rows[0].at
  },

  // The bill a supplier's reference was recorded under, or the claim:
  // its lines priced by the VAT core library's `priced`, as an invoice's
  // are, each quantity and VAT rate as its column holds it and each levy
  // stacked on a line at its own rate, and its
  // number as the id column's DEFAULT makes it.
  async claim(input) {
    const found = await tx.query<Figures<Omit<Recorded, 'merged'>> & By>(
      `SELECT b.id AS bill, b.circle, b.currency, cella.minor(b.net)::text AS net, cella.minor(b.vat)::text AS vat,
              cella.minor(b.total)::text AS total, ${by}
       FROM bill.bill b WHERE b.supplier = $1 AND b.reference = $2`,
      [input.supplier, input.reference],
    )
    if (found.rows[0]) {
      const { actor, today, ...r } = found.rows[0]
      return { merged: { ...figures<Omit<Recorded, 'merged'>>(r), merged: true }, by: { actor, today } }
    }
    const { rows } = await tx.query<Figures<Claim> & By>(
      `WITH lines AS (${priced('$1', '$5')}),
       sums AS (SELECT sum(amount)::bigint AS net, sum(vat + levied)::bigint AS vat FROM lines)
       SELECT 'bi-' || to_char(nextval('bill.number'), 'FM9999999999999990000') AS bill,
              coalesce($2, circle.assembly()) AS circle, cella.base() AS currency,
              to_char($3::date, 'YYYY-MM-DD') AS issued, to_char(coalesce($4::date, $3::date + 30), 'YYYY-MM-DD') AS due,
              sums.net::text AS net, (CASE WHEN sums.vat > 0 THEN sums.vat END)::text AS vat, (sums.net + sums.vat)::text AS total,
              (SELECT jsonb_agg(jsonb_build_object('n', l.n, 'description', l.description,
                 'quantity', l.quantity::numeric(12, 3)::text, 'unit_price', l.unit_price, 'amount', l.amount,
                 'vat_rate', bill.percent(l.vat_rate)::text)
                 || CASE WHEN l.stacked IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('stacked',
                      (SELECT jsonb_agg(jsonb_build_object('levy', s.levy, 'rate', bill.percent(s.rate)::text) ORDER BY s.levy)
                       FROM jsonb_to_recordset(l.stacked) AS s (levy text, rate numeric))) END
                 ORDER BY l.n) FROM lines l) AS priced,
              ${by}
       FROM sums`,
      [JSON.stringify(input.lines), input.circle ?? null, input.issued, input.due ?? null, JSON.stringify(input.stacked ?? [])],
    )
    const { actor, today, ...claim } = rows[0]
    return { merged: null, claim: figures<Claim>(claim), by: { actor, today } }
  },

  // Under the row-level policies of whoever the connection reads as, so a
  // bill its reader cannot read is none.
  async load(bill) {
    const { rows } = await tx.query<Figures<Evolved>>(`SELECT ${columns} FROM bill.bill b WHERE b.id = $1`, [bill])
    const b = rows[0]
    return b ? figures<Evolved>(b) : null
  },

  async by() {
    const { rows } = await tx.query<By>(`SELECT ${by}`)
    return rows[0]
  },

  // A record's bill and lines in one statement; the same supplier's
  // reference recorded since inserts neither.
  async append(next, from, lines) {
    if (from === null) {
      const { rows } = await tx.query(
        `WITH made AS (
           INSERT INTO bill.bill (circle, id, supplier, reference, issued, due, label, category, currency, net, vat, total, recorded, recorder)
           VALUES ($1, $2, $3, $4, $5::date, $6::date, $7, $8, $9, cella.amount($10::bigint), cella.amount($11::bigint),
                   cella.amount($12::bigint), $13::date, $14)
           ON CONFLICT (supplier, reference) DO NOTHING
           RETURNING id, circle
         ),
         lined AS (
           INSERT INTO bill.line (bill, circle, n, description, quantity, unit_price, amount, vat_rate)
           SELECT made.id, made.circle, l.n, l.description, l.quantity::numeric, cella.amount(l.unit_price), cella.amount(l.amount), l.vat_rate::numeric
           FROM made, jsonb_to_recordset($15::jsonb) AS l (n integer, description text, quantity text, unit_price bigint, amount bigint, vat_rate text)
         ),
         stacked AS (
           INSERT INTO bill.stacked (bill, circle, n, levy, rate)
           SELECT made.id, made.circle, l.n, s.levy, s.rate::numeric
           FROM made, jsonb_to_recordset($15::jsonb) AS l (n integer, stacked jsonb)
           CROSS JOIN LATERAL jsonb_to_recordset(coalesce(l.stacked, '[]')) AS s (levy text, rate text)
         )
         SELECT id FROM made`,
        [next.circle, next.id, next.supplier, next.reference, next.issued, next.due, next.label, next.category, next.currency,
          next.net, next.vat, next.total, next.recorded, next.recorder, JSON.stringify(lines ?? [])],
      )
      return rows.length === 1
    }
    const { rowCount } = await tx.query(
      `UPDATE bill.bill SET status = $2, approved = $3::date, approver = $4, paid = $5::date
       WHERE id = $1 AND status = $6`,
      [next.id, next.status, next.approved, next.approver, next.paid, from],
    )
    return rowCount === 1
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
