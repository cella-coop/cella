import type { Db, Read } from '@cella/org-db'
import type { Account, Period } from '../../../shared/models/account.ts'
import type { OpenPeriod } from '../../../shared/models/period.ts'

const columns = 'code AS id, code, label, kind, parent, holder, frozen, cash'

// The chart as the collection lists it, by code, each account cash or
// other as its badge shows it.
export const chart: Read = {
  sql: `SELECT code AS id, code, label, kind, parent, holder, frozen, CASE WHEN cash THEN 'cash' ELSE 'other' END AS cash FROM account.account`,
  order: 'code',
}

// The chart, by code as text, so classes read in order: 1 before 4 before 6.
export async function accounts(db: Db): Promise<Account[]> {
  const { rows } = await db.query<Account>(`SELECT ${columns} FROM account.account ORDER BY code`)
  return rows
}

// The accounts of the codes it reads, in their order, one not there or
// the reader cannot read left out.
export async function account(db: Db, codes: readonly string[]): Promise<Account[]> {
  const { rows } = await db.query<Account>(`SELECT ${columns} FROM account.account WHERE code = ANY($1::text[])`, [codes])
  const by = new Map(rows.map((r) => [r.code, r]))
  return codes.flatMap((c) => by.get(c) ?? [])
}

// The latest month first, each open or closed as its badge shows it.
export const periods: Read = {
  sql: `SELECT month AS id, month, to_char(closed, 'YYYY-MM-DD') AS closed, CASE WHEN closed IS NULL THEN 'open' ELSE 'closed' END AS state
        FROM account.period`,
  order: 'month DESC',
}

// The periods of the months it reads, in their order.
export async function period(db: Db, months: readonly string[]): Promise<Period[]> {
  const { rows } = await db.query<Period>(
    `SELECT month AS id, month, to_char(closed, 'YYYY-MM-DD') AS closed FROM account.period WHERE month = ANY($1::text[])`,
    [months],
  )
  const by = new Map(rows.map((r) => [r.month, r]))
  return months.flatMap((m) => by.get(m) ?? [])
}

// The month the books open next: the one after the latest they hold, or
// the verdict date's where they hold none.
export async function nextPeriod(db: Db): Promise<OpenPeriod> {
  const { rows } = await db.query<{ month: string }>(
    `SELECT coalesce(to_char(to_date(max(month), 'YYYY-MM') + interval '1 month', 'YYYY-MM'), to_char(cella.verdict_date(), 'YYYY-MM')) AS month
     FROM account.period`,
  )
  return { month: rows[0].month }
}
