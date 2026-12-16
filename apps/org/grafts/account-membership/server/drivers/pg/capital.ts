import { whole, type Db } from '@cella/org-db'
import type { Capital, Rights, Statutes } from '../../../shared/models/capital.ts'

const columns = `member, name, status, shares, value, subscribed, account, frozen, allowance`

// Each member's capital, for each of the addresses it reads, in their
// order, or null before the share has a value.
export async function capital(db: Db, members: readonly string[]): Promise<(Capital | null)[]> {
  const { rows } = await db.query<Capital>(`SELECT ${columns} FROM account_membership.capital WHERE member = ANY($1::text[])`, [members])
  const by = new Map(rows.map((r) => [r.member, r]))
  return members.map((m) => {
    const r = by.get(m)
    return r ? { ...r, value: whole(r.value), subscribed: whole(r.subscribed), allowance: whole(r.allowance, true) } : null
  })
}

// Each member's subscribed capital, by address, for the members list.
export const subscribed = 'SELECT member AS id, subscribed AS capital FROM account_membership.capital'

// Who holds each capital account, by its code, for the chart.
export const holders = 'SELECT account AS id, name AS holder FROM account_membership.capital WHERE account IS NOT NULL'

// The statutes' capital clauses in force on the scope's day.
export async function statutes(db: Db): Promise<Statutes | null> {
  const { rows } = await db.query<Statutes>(
    `SELECT c.id AS terms, c.currency, cella.minor(c.share) AS share, c.minimum, c.instalments, c.delay, c.repayments
     FROM account.adopted c WHERE c.id = account.capital_for(cella.verdict_date())`,
  )
  return rows[0] ? { ...rows[0], share: whole(rows[0].share) } : null
}

// Each member's capital and the statutes their page reads back, for each
// of the addresses it reads, in their order: what they own, and what
// joining asks of them. The statutes, every member's alike, are read
// once for the call.
export async function rights(db: Db, members: readonly string[]): Promise<(Rights | null)[]> {
  const held = await capital(db, members)
  const s = held.some(Boolean) ? await statutes(db) : null
  return held.map((c) => (c ? { ...c, statutes: s } : null))
}
