import { whole, type Db } from '@cella/org-db'
import { priced } from '@cella/org-vat'
import type { Evolved } from '../../../shared/models/evolve.ts'
import type { By, Claim, Invoices, Open } from '../../ports/index.ts'
import { printed } from './invoice.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// An invoice's columns as evolve holds them, its amounts' minor units as
// text, read whole, and whether a personal value stands, but its value;
// and its owning circle.
const columns = `i.circle, i.id, i.series, i.number, to_char(i.issued, 'YYYY-MM-DD') AS issued,
  to_char(i.due, 'YYYY-MM-DD') AS due, i.seller, i.label, i.currency,
  cella.minor(i.net)::text AS net, cella.minor(i.vat)::text AS vat, cella.minor(i.total)::text AS total,
  to_char(i.sent, 'YYYY-MM-DD') AS sent, to_char(i.voided, 'YYYY-MM-DD') AS voided,
  i.bill_address IS NOT NULL AS addressed, i.reason IS NOT NULL AS reasoned`

type Figures<T> = Omit<T, 'net' | 'vat' | 'total'> & { net: string; vat: string | null; total: string }
const figures = <T extends { net: number; vat: number | null; total: number }>(r: Figures<T>): T =>
  ({ ...r, net: whole(r.net), vat: whole(r.vat, true), total: whole(r.total) }) as T

type Loaded = Figures<Omit<Evolved, 'bill_to' | 'bill_address' | 'reason'>> & { circle: string; addressed: boolean; reasoned: boolean }

// An instant as a receipt names it, in UTC to the second,
// `2026-10-24T09:30:00Z`, whatever the session's time zone.
const instant = (column: string) => `to_char((${column}) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`

// A personal value evolve holds as its commitment, unread: the append
// writes only what the command names.
const unread = { commitment: null, n: 0 }

// The Invoices port over `invoice.invoice`, `invoice.line`,
// `invoice.payment` and `invoice.delivery`, on the reader's connection for a load and on a
// write's transaction for the rest.
export const postgres: Open = (tx: Db): Invoices => ({
  // The jurisdiction whose levies a line bears, as the database's record
  // holds it.
  async levying() {
    const { rows } = await tx.query<{ at: string }>('SELECT coalesce(subdivision, country) AS at FROM cella.jurisdiction')
    return rows[0].at
  },

  // The rate service the build's data names, null where it names none,
  // and the verdict date, as the connection reads them.
  async taxing() {
    const { rows } = await tx.query<{ service: string | null; today: string }>(
      `SELECT cella.jurisdiction_data('invoice') ->> 'rates' AS service, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`,
    )
    return rows[0]
  },

  // Spends the series' next number (`invoice.spend`), then prices the
  // lines by the VAT core library's `priced`, as a bill's are, each
  // quantity and VAT rate as its column holds it, a line `taxed` names at
  // the rate read for it in place of its own, and names the seller as
  // the coop's particulars name it then (`invoice.seller`) and the number
  // its series issues next, read once the number is spent.
  async claim(input, taxed) {
    const spent = await tx.query<{ number: number }>('SELECT invoice.spend($1) AS number', [input.series])
    const { number } = spent.rows[0]
    const { rows } = await tx.query<Figures<Omit<Claim, 'number'>> & By>(
      `WITH lines AS (
         SELECT p.n, p.description, p.quantity, p.unit_price, p.amount, t.rate AS vat_rate, cella.line_vat(p.amount, t.rate) + p.levied AS vat, p.stacked
         FROM (${priced('$3', '$7')}) p
         CROSS JOIN LATERAL (SELECT CASE WHEN p.n = ANY($5::integer[]) THEN $6::numeric ELSE p.vat_rate END AS rate) t
       ),
       sums AS (SELECT sum(amount)::bigint AS net, sum(vat)::bigint AS vat FROM lines)
       SELECT invoice.number_id($1, $2) AS invoice, (SELECT s.next FROM invoice.series s WHERE s.name = $1) AS next,
              circle.assembly() AS circle, cella.base() AS currency,
              to_char(coalesce($4::date, cella.verdict_date() + 30), 'YYYY-MM-DD') AS due, invoice.seller() AS seller,
              sums.net::text AS net, (CASE WHEN sums.vat > 0 THEN sums.vat END)::text AS vat, (sums.net + sums.vat)::text AS total,
              (SELECT jsonb_agg(jsonb_build_object('n', l.n, 'description', l.description,
                 'quantity', l.quantity::numeric(12, 3)::text, 'unit_price', l.unit_price, 'amount', l.amount,
                 'vat_rate', invoice.percent(l.vat_rate)::text)
                 || CASE WHEN l.stacked IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('stacked',
                      (SELECT jsonb_agg(jsonb_build_object('levy', s.levy, 'rate', invoice.percent(s.rate)::text) ORDER BY s.levy)
                       FROM jsonb_to_recordset(l.stacked) AS s (levy text, rate numeric))) END
                 ORDER BY l.n) FROM lines l) AS priced,
              ${by}
       FROM sums`,
      [input.series, number, JSON.stringify(input.lines), input.due ?? null, taxed?.lines ?? [], taxed?.rate ?? null, JSON.stringify(input.stacked ?? [])],
    )
    const { actor, today, ...claim } = rows[0]
    return { claim: { ...figures<Omit<Claim, 'number'>>(claim), number }, by: { actor, today } }
  },

  // Under the row-level policies of whoever the connection reads as, so an
  // invoice its reader cannot read is none.
  async load(invoice) {
    const { rows } = await tx.query<Loaded>(`SELECT ${columns} FROM invoice.invoice i WHERE i.id = $1`, [invoice])
    const i = rows[0]
    if (!i) {
      return null
    }
    const { circle, addressed, reasoned, ...held } = i
    return {
      invoice: { ...figures<Omit<Evolved, 'bill_to' | 'bill_address' | 'reason'>>(held), bill_to: unread, bill_address: addressed ? unread : null, reason: reasoned ? unread : null },
      circle,
    }
  },

  // What its PDF prints, under the same policies, so a delivery carries
  // the invoice as issued and only to whoever reads it.
  async printed(invoice) {
    const [found] = await printed(tx, [invoice])
    return found ?? null
  },

  async by() {
    const { rows } = await tx.query<By>(`SELECT ${by}`)
    return rows[0]
  },

  // An issue's invoice and lines in one statement; a send dates it sent
  // and a void voids it, each setting only its own columns, since
  // `invoice.voided_once` fires by the columns an update sets, and each
  // only where the invoice is still sent and voided as it was loaded.
  async append(next, from, words, circle) {
    if (from === null) {
      const { rows } = await tx.query(
        `WITH made AS (
           INSERT INTO invoice.invoice (circle, id, series, number, issued, due, bill_to, bill_address, seller, label, currency, net, vat, total)
           VALUES ($1, $2, $3, $4, $5::date, $6::date, $7, $8, $9::jsonb, $10, $11, cella.amount($12::bigint), cella.amount($13::bigint),
                   cella.amount($14::bigint))
           RETURNING id, circle
         ),
         lined AS (
           INSERT INTO invoice.line (invoice, circle, n, description, quantity, unit_price, amount, vat_rate)
           SELECT made.id, made.circle, l.n, l.description, l.quantity::numeric, cella.amount(l.unit_price), cella.amount(l.amount), l.vat_rate::numeric
           FROM made, jsonb_to_recordset($15::jsonb) AS l (n integer, description text, quantity text, unit_price bigint, amount bigint, vat_rate text)
         ),
         stacked AS (
           INSERT INTO invoice.stacked (invoice, circle, n, levy, rate)
           SELECT made.id, made.circle, l.n, s.levy, s.rate::numeric
           FROM made, jsonb_to_recordset($15::jsonb) AS l (n integer, stacked jsonb)
           CROSS JOIN LATERAL jsonb_to_recordset(coalesce(l.stacked, '[]')) AS s (levy text, rate text)
         ),
         rated AS (
           INSERT INTO invoice.rated (invoice, circle, service, jurisdiction, code, rate, day)
           SELECT made.id, made.circle, r.service, r.jurisdiction, r.code, r.rate::numeric, r.day::date
           FROM made, jsonb_to_record($16::jsonb) AS r (service text, jurisdiction text, code text, rate text, day text)
           WHERE $16::jsonb IS NOT NULL
         )
         SELECT id FROM made`,
        [circle, next.id, next.series, next.number, next.issued, next.due, words.bill_to, words.bill_address ?? null, JSON.stringify(next.seller),
          next.label, next.currency, next.net, next.vat, next.total, JSON.stringify(words.priced ?? []),
          words.rated ? JSON.stringify(words.rated) : null],
      )
      return rows.length === 1
    }
    const version = `id = $1 AND sent IS NOT DISTINCT FROM $2::date AND voided IS NOT DISTINCT FROM $3::date`
    if (next.voided !== from.voided) {
      const { rowCount } = await tx.query(`UPDATE invoice.invoice SET voided = $4::date, reason = $5 WHERE ${version}`, [
        next.id, from.sent, from.voided, next.voided, words.reason,
      ])
      return rowCount === 1
    }
    if (next.sent !== from.sent) {
      const { rowCount } = await tx.query(`UPDATE invoice.invoice SET sent = $4::date WHERE ${version}`, [next.id, from.sent, from.voided, next.sent])
      return rowCount === 1
    }
    return true
  },

  // The payment with a receipt (`cella.receipt`); a reference already
  // recorded inserts nothing, and is read as recorded before.
  async receive(input) {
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
        receipt: Number(fresh.rows[0].receipt),
      }
    }
    const { rows } = await tx.query<{ id: string; at: string }>(
      `SELECT id, to_char(at, 'YYYY-MM-DD') AS at FROM invoice.payment WHERE invoice = $1 AND reference = $2`,
      [input.invoice, input.reference],
    )
    return { paid: { invoice: input.invoice, payment: Number(rows[0].id), at: rows[0].at, merged: true }, receipt: null }
  },

  // Under the row-level policies of whoever the connection reads as, so a
  // delivery of an invoice its reader cannot read is none.
  async delivery(key) {
    const { rows } = await tx.query<{ invoice: string; circle: string; access: string; at: string | null }>(
      `SELECT d.invoice, d.circle, d.access, ${instant('d.at')} AS at FROM invoice.delivery d WHERE d.key = $1`,
      [key],
    )
    return rows[0] ?? null
  },

  // The delivery in the invoice's circle, only where the invoice is not
  // voided; a key asked before inserts nothing.
  async ask(invoice, d) {
    const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM invoice.invoice WHERE id = $1 AND voided IS NULL', [invoice])
    if (!rows[0]) {
      return false
    }
    await tx.query(
      `INSERT INTO invoice.delivery (circle, key, invoice, access, receiver, profile) VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (key) DO NOTHING`,
      [rows[0].circle, d.key, invoice, d.access, d.to, d.profile],
    )
    return true
  },

  // Sets the receipt only where none stands, then reads the one kept: the
  // statement's snapshot reads the row as it was, so a receipt set by it
  // is the one it returned.
  async acknowledge(key, at) {
    const { rows } = await tx.query<{ at: string | null }>(
      `WITH set AS (
         UPDATE invoice.delivery SET at = date_trunc('second', $2::timestamptz) WHERE key = $1 AND at IS NULL RETURNING at
       )
       SELECT ${instant('coalesce((SELECT at FROM set), d.at)')} AS at FROM invoice.delivery d WHERE d.key = $1`,
      [key, at],
    )
    return rows[0]?.at ?? null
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
