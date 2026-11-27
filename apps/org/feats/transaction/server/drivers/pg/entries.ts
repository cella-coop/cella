import { whole, type Db } from '@cella/org-db'
import { drawn, type AccountsCodes, type Evolved, type EvolvedLine, type Side } from '../../../shared/models/index.ts'
import type { Entries, Head, OpenEntries } from '../../ports/index.ts'

// An entry as the load reads it, its lines' amounts in minor units as
// text, null for a person's.
type Read = Omit<Evolved, 'lines'> & { lines: { n: number; account: string; side: Side; amount: string | null; person: string | null }[] }

// The Entries port over `transaction.entry`, `transaction.line` and
// `transaction.journal`, on the reader's connection for a load and on a
// write's transaction for the rest.
export const postgres: OpenEntries = (tx: Db): Entries => ({
  // Under the row-level policies of whoever the connection reads as, so an
  // entry its reader cannot read is none, and its lines as they read them;
  // a person's figure the load leaves uncommitted, as evolve reads only
  // that it is there.
  async load(entry) {
    const { rows } = await tx.query<Read>(
      `SELECT e.id, to_char(e.date, 'YYYY-MM-DD') AS date, e.label, e.corrects, e.currency,
         coalesce((SELECT json_agg(json_build_object('n', l.n, 'account', l.account, 'side', l.side,
             'amount', CASE WHEN l.person IS NULL THEN cella.minor(l.amount)::text END, 'person', l.person) ORDER BY l.n)
           FROM transaction.line l WHERE l.entry = e.id), '[]') AS lines
       FROM transaction.entry e WHERE e.id = $1`,
      [entry],
    )
    const e = rows[0]
    if (!e) {
      return null
    }
    const lines = e.lines.map((l): EvolvedLine => ({ ...l, amount: l.person === null ? whole(l.amount) : { commitment: null, n: 0 } }))
    return { ...e, lines }
  },

  async head() {
    const { rows } = await tx.query<Head>(
      `SELECT j.last, cella.base() AS base, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today FROM transaction.journal j`,
    )
    return rows[0]
  },

  // The insert reads the counter as the statement starts, and the
  // journal's trigger numbers the entry under its lock, so an append over
  // a journal moved since writes nothing, or is refused by the trigger.
  // The receipt it takes is the transaction's, read without reading the
  // entry back, so a dry run, which reads as its reader, makes an entry
  // its reader may not read.
  async append(next, last, figures) {
    const { rowCount } = await tx.query(
      `INSERT INTO transaction.entry (id, date, label, corrects, receipt, currency)
       SELECT $1, $2, $3, $4, cella.receipt(), $5 FROM transaction.journal WHERE last = $6`,
      [next.id, next.date, next.label, next.corrects, next.currency, last],
    )
    if (!rowCount) {
      return null
    }
    const { rows } = await tx.query<{ receipt: string }>('SELECT cella.receipt()::text AS receipt')
    const lines = next.lines.map((l, i) => ({ account: l.account, side: l.side, cents: typeof l.amount === 'number' ? l.amount : figures[i], person: l.person }))
    await tx.query(
      `INSERT INTO transaction.line (entry, n, account, side, amount, person)
     SELECT $1, x.n, x.account, x.side, cella.amount(x.cents), x.person
     FROM ROWS FROM (jsonb_to_recordset($2::jsonb) AS (account text, side text, cents bigint, person text))
       WITH ORDINALITY AS x (account, side, cents, person, n)`,
      [next.id, JSON.stringify(lines)],
    )
    return rows[0]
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

  // As `transaction.vat_return` reads it, under the row-level policies of
  // whoever the connection reads as; each box in minor units as text.
  async vatReturn(start, finish) {
    const { rows } = await tx.query<Record<string, string>>('SELECT * FROM transaction.vat_return($1, $2)', [start, finish])
    const r = rows[0]
    return {
      currency: r.currency,
      vatDueSales: whole(r.vat_due_sales),
      vatDueAcquisitions: whole(r.vat_due_acquisitions),
      totalVatDue: whole(r.total_vat_due),
      vatReclaimed: whole(r.vat_reclaimed),
      netVatDue: whole(r.net_vat_due),
      totalSales: whole(r.total_sales),
      totalPurchases: whole(r.total_purchases),
      totalSupplied: whole(r.total_supplied),
      totalAcquisitions: whole(r.total_acquisitions),
    }
  },

  // As `transaction.accounts` reads each code, under the row-level
  // policies of whoever the connection reads as, gathered by the codes the
  // build's jurisdiction data names; the name the society's particulars
  // hold, and the base.
  async accounts(start, finish) {
    const { rows } = await tx.query<{ account: string; moved: string; closing: string }>('SELECT * FROM transaction.accounts($1, $2)', [start, finish])
    const of = (
      await tx.query<{ name: string | null; currency: string; codes: AccountsCodes }>(
        `SELECT (SELECT legal_name FROM circle.particulars()) AS name, cella.base() AS currency, cella.jurisdiction_data('transaction') -> 'accounts' AS codes`,
      )
    ).rows[0]
    return drawn(
      rows.map((r) => ({ account: r.account, moved: whole(r.moved), closing: whole(r.closing) })),
      of.codes,
      { name: of.name ?? '', currency: of.currency, start, end: finish },
    )
  },
})
