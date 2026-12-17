import { whole, type Db } from '@cella/org-db'
import type { Instalment, Plan, Withheld } from '../../../shared/models/plan.ts'

// Each member's plan, for each member of the ids it reads, in their
// order: their instalments and what each month's pay withheld, what they
// still owe, and the most instalments the statutes still allow, less
// those their pay withheld already.
export async function plan(db: Db, members: readonly string[], actor: string | null): Promise<Plan[]> {
  const { rows } = await db.query<{ member: string; instalments: number | null; each: string | null; since: string | null; unpaid: string | null; allowed: number | null }>(
    `SELECT x.member, p.instalments, cella.minor(p.each) AS each, to_char(p.since, 'YYYY-MM-DD') AS since, c.unpaid,
            (SELECT greatest(t.instalments - (SELECT count(*) FROM account_membership_payslip_transaction.withheld w WHERE w.member = x.member), 0)::integer
             FROM account.adopted t WHERE t.id = account.capital_for(cella.verdict_date())) AS allowed
     FROM unnest($1::text[]) AS x(member)
     LEFT JOIN account_membership_payslip_transaction.plan p ON p.member = x.member
     LEFT JOIN account_membership_transaction.called c ON c.member = x.member`,
    [members],
  )
  const withheld = await db.query<Instalment & { member: string }>(
    `SELECT w.member, w.month || '~' || w.member AS id, w.month, cella.minor(w.amount) AS amount, w.entry
     FROM account_membership_payslip_transaction.withheld w WHERE w.member = ANY($1::text[]) ORDER BY w.month DESC`,
    [members],
  )
  return members.map((member) => {
    const p = rows.find((r) => r.member === member)
    return {
      instalments: p?.instalments ?? null,
      each: whole(p?.each, true),
      since: p?.since ?? null,
      unpaid: Math.max(whole(p?.unpaid ?? 0), 0),
      allowed: p?.allowed ?? null,
      own: actor === member,
      withheld: withheld.rows.filter((w) => w.member === member).map(({ member: _, ...w }) => ({ ...w, amount: whole(w.amount) })),
    }
  })
}

// What each payslip's pay withheld, for each of the ids it reads,
// `<month>~<member>`, in their order, and the net it was withheld from;
// none where its pay withheld nothing.
export async function withheld(db: Db, ids: readonly string[]): Promise<(Withheld | null)[]> {
  const { rows } = await db.query<Withheld & { id: string }>(
    `SELECT w.month || '~' || w.member AS id, cella.minor(w.amount) AS amount, w.entry, cella.minor(s.net) AS net
     FROM account_membership_payslip_transaction.withheld w
     LEFT JOIN payslip.booked s ON s.month = w.month AND s.member = w.member
     WHERE w.month || '~' || w.member = ANY($1::text[])`,
    [ids],
  )
  return ids.map((id) => {
    const r = rows.find((x) => x.id === id)
    return r ? { amount: whole(r.amount), entry: r.entry, net: whole(r.net, true) } : null
  })
}
