import { whole, type Db } from '@cella/org-db'
import type { Instalment, Plan, Withheld } from '../../../shared/models/plan.ts'

// A member's plan: their instalments and what each month's pay withheld,
// what they still owe, and the most instalments the statutes still allow,
// less those their pay withheld already.
export async function plan(db: Db, member: string, actor: string | null): Promise<Plan> {
  const { rows } = await db.query<{ instalments: number | null; each: string | null; since: string | null; unpaid: string | null; allowed: number | null }>(
    `SELECT p.instalments, cella.minor(p.each) AS each, to_char(p.since, 'YYYY-MM-DD') AS since, c.unpaid,
            (SELECT greatest(t.instalments - (SELECT count(*) FROM account_membership_payslip_transaction.withheld w WHERE w.member = x.member), 0)::integer
             FROM account.terms t WHERE t.id = account.capital_for(cella.verdict_date())) AS allowed
     FROM (SELECT $1::text AS member) x
     LEFT JOIN account_membership_payslip_transaction.plan p ON p.member = x.member
     LEFT JOIN account_membership_transaction.called c ON c.member = x.member`,
    [member],
  )
  const withheld = await db.query<Instalment>(
    `SELECT w.month || '~' || w.member AS id, w.month, cella.minor(w.amount) AS amount, w.entry
     FROM account_membership_payslip_transaction.withheld w WHERE w.member = $1 ORDER BY w.month DESC`,
    [member],
  )
  const p = rows[0]
  return {
    instalments: p?.instalments ?? null,
    each: whole(p?.each, true),
    since: p?.since ?? null,
    unpaid: Math.max(whole(p?.unpaid ?? 0), 0),
    allowed: p?.allowed ?? null,
    own: actor === member,
    withheld: withheld.rows.map((w) => ({ ...w, amount: whole(w.amount) })),
  }
}

// What a payslip's pay withheld, by its id, `<month>~<member>`, and the
// net it was withheld from.
export async function withheld(db: Db, id: string): Promise<Withheld | null> {
  const [month, member] = id.split('~')
  const { rows } = await db.query<Withheld>(
    `SELECT cella.minor(w.amount) AS amount, w.entry, cella.minor(s.net) AS net
     FROM account_membership_payslip_transaction.withheld w
     LEFT JOIN payslip.payslip s ON s.month = w.month AND s.member = w.member
     WHERE w.month = $1 AND w.member = $2`,
    [month, member],
  )
  return rows[0] ? { ...rows[0], amount: whole(rows[0].amount), net: whole(rows[0].net, true) } : null
}
