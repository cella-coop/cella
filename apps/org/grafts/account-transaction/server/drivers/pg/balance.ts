import { whole, numbered, type Db } from '@cella/org-db'
import type { Balance, Dated, Ledger, Movement } from '../../../shared/models/balance.ts'

const number = (b: Record<string, unknown>): Balance => ({ debit: whole(b.debit), credit: whole(b.credit), balance: whole(b.balance) })

// The trial balance, by account code, from `account_transaction.balance`.
export const balances = 'SELECT code AS id, debit::bigint AS debit, credit::bigint AS credit, balance::bigint AS balance FROM account_transaction.balance'

// What each entry is about, by the chart: its category and its flow
// (`account_transaction.about`), joined onto the entries the reader reads.
export const categories = 'SELECT id, category, flow FROM account_transaction.about()'

// Whether the whole journal's debits and credits agree, whatever the
// reader reads of it.
export async function agrees(db: Db): Promise<{ agrees: boolean }> {
  const { rows } = await db.query<{ agrees: boolean }>('SELECT account_transaction.agrees() AS agrees')
  return rows[0]
}

// The balance of each account of the codes it reads, in their order,
// and every line posted to it, the latest first.
export async function ledger(db: Db, codes: readonly string[]): Promise<Ledger[]> {
  const total = await db.query<{ code: string; debit: unknown; credit: unknown; balance: unknown }>('SELECT code, debit, credit, balance FROM account_transaction.balance WHERE code = ANY($1::text[])', [codes])
  const { rows } = await db.query<Movement & { account: string }>(
    `SELECT l.account, l.entry || '/' || l.n AS id, l.entry, to_char(e.date, 'YYYY-MM-DD') AS date, e.label, l.side, cella.minor(l.amount) AS cents
     FROM transaction.lines l JOIN transaction.entries e ON e.id = l.entry
     WHERE l.account = ANY($1::text[]) ORDER BY e.date DESC, ${numbered('e.id', 'DESC')}, l.n`,
    [codes],
  )
  const by = new Map(total.rows.map((t) => [t.code, t]))
  return codes.map((c) => ({
    ...number(by.get(c) ?? { debit: 0, credit: 0, balance: 0 }),
    movements: rows.filter((r) => r.account === c).map(({ account: _, ...r }) => ({ ...r, cents: whole(r.cents) })),
  }))
}

// The entries dated in each period of the months it reads, in their
// order, the earliest first, each with what it moved; the journal's own
// policies keep the ones its reader reads.
export async function entries(db: Db, months: readonly string[]): Promise<Dated[][]> {
  const { rows } = await db.query<Dated & { month: string }>(
    `SELECT to_char(e.date, 'YYYY-MM') AS month, e.id, to_char(e.date, 'YYYY-MM-DD') AS date, e.label, transaction.amount(e.id) AS amount
     FROM transaction.entries e WHERE to_char(e.date, 'YYYY-MM') = ANY($1::text[]) ORDER BY e.date, ${numbered('e.id')}`,
    [months],
  )
  return months.map((m) => rows.filter((r) => r.month === m).map(({ month: _, ...r }) => ({ ...r, amount: whole(r.amount) })))
}
