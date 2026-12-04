import { personal, plus, type Db } from '@cella/org-db'
import type { Role } from '../models/jurisdiction.ts'
import type { Entry, Posted } from '../models/transaction.ts'

// Writes an entry and its lines inside a write's transaction, numbered from
// the journal's sequence and ordered by a receipt. Whether it balances is the
// feat's deferred trigger's; whether its accounts and period take it, the
// account-transaction graft's. The writes that post, this feat's own and the
// grafts', share it. Its currency is the one the entry names, the coop's
// base where it names none, which it returns.
export async function record(tx: Db, entry: Entry, corrects?: string): Promise<Posted> {
  const { rows } = await tx.query<{ id: string; receipt: string; currency: string }>(
    `INSERT INTO transaction.entry (date, label, corrects, receipt, currency)
     VALUES ($1, $2, $3, cella.receipt(), coalesce($4, cella.base()))
     RETURNING id, receipt, currency`,
    [entry.date, entry.label, corrects ?? null, entry.currency ?? null],
  )
  const { id, receipt, currency } = rows[0]
  await tx.query(
    `INSERT INTO transaction.line (entry, n, account, side, amount, person)
     SELECT $1, x.n, x.account, x.side, cella.amount(x.cents), x.person
     FROM ROWS FROM (jsonb_to_recordset($2::jsonb) AS (account text, side text, cents bigint, person text))
       WITH ORDINALITY AS x (account, side, cents, person, n)`,
    [id, JSON.stringify(entry.lines)],
  )
  return { entry: id, receipt: Number(receipt), currency }
}

// What the log keeps of an entry so its fold posts it again
// (`transaction.fold_record`): its date, its label, its currency and its
// lines, as the journal shows them, but a person's line, whose amount it commits to
// beside the person, so the vault keeps their figure and no entry shows
// it. A write that posts, this feat's or a graft's, carries it in its
// payload.
export const logged = (entry: Entry) => ({
  date: entry.date,
  label: entry.label,
  ...(entry.currency ? { currency: entry.currency } : {}),
  lines: entry.lines.map((l) => (l.person ? { ...l, cents: personal('transaction.line.amount', l.person, l.cents) } : { ...l })),
})

// What the log commits to for an entry this feat posts: the entry as
// `logged` keeps it, and `amount`, the sum of its debits, added exactly and
// refused past what a number holds, which is what a
// mandate's limit caps.
export const committed = (posted: Posted, entry: Entry) => ({
  entry: posted.entry,
  amount: plus(...entry.lines.filter((l) => l.side === 'debit').map((l) => l.cents)),
  ...logged({ ...entry, currency: posted.currency }),
})

// The codes the roles a posting names stand for in the jurisdiction's
// chart, read as `transaction.code` reads them, which refuses a role the
// data does not map (architecture.md, "Account roles").
export async function codes<R extends Role>(db: Db, roles: readonly R[]): Promise<Record<R, string>> {
  const { rows } = await db.query<{ role: R; code: string }>(
    'SELECT r AS role, transaction.code(r) AS code FROM unnest($1::text[]) r',
    [roles],
  )
  return Object.fromEntries(rows.map((r) => [r.role, r.code])) as Record<R, string>
}
