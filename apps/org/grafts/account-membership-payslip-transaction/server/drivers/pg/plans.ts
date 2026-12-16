import type { Db } from '@cella/org-db'
import type { Planned, PaidThrough, Withholding } from '../../../shared/models/evolve.ts'
import type { By, Open, Plans } from '../../ports/index.ts'

// The member's rows as evolve holds them, each personal figure left out,
// which the write knows, and its commitment, which the log keeps.
type Rows = { plans: Planned[]; withheld: Withholding[]; paid: PaidThrough[] } & By

// The Plans port over `account_membership_payslip_transaction.*`, on a
// write's transaction.
export const postgres: Open = (tx: Db): Plans => ({
  async owed(member, instalments) {
    // In the currency of the subscription it pays.
    const { rows } = await tx.query<{ each: string | null; currency: string; circle: string | null }>(
      `SELECT (SELECT (c.unpaid + $2 - 1) / $2 FROM account_membership_transaction.called c WHERE c.member = $1 AND c.unpaid > 0) AS each,
              coalesce((SELECT s.currency FROM account_membership_transaction.subscription s WHERE s.member = $1), cella.base()) AS currency,
              (SELECT a.circle FROM account_membership_transaction.called c JOIN account.accounts a ON a.code = c.account WHERE c.member = $1) AS circle`,
      [member, instalments],
    )
    return rows[0]
  },

  // Who writes, as the write's transaction reads it (`write` sets it; the
  // notary's `cella.actor()` names them only as it judges), and the
  // verdict date.
  async load(member) {
    const { rows } = await tx.query<Rows>(
      `SELECT coalesce((SELECT json_agg(json_build_object('member', p.member, 'instalments', p.instalments, 'currency', p.currency,
                                                'since', to_char(p.since, 'YYYY-MM-DD'), 'prior', p.prior, 'each', NULL))
                         FROM account_membership_payslip_transaction.plan p WHERE p.member = $1), '[]') AS plans,
              coalesce((SELECT json_agg(json_build_object('month', w.month, 'member', w.member, 'currency', w.currency, 'entry', w.entry, 'amount', NULL))
                         FROM account_membership_payslip_transaction.withheld w WHERE w.member = $1), '[]') AS withheld,
              coalesce((SELECT json_agg(json_build_object('entry', d.entry, 'member', d.member, 'currency', d.currency, 'via', d.via, 'committed', NULL))
                         FROM account_membership_transaction.paid d WHERE d.member = $1 AND d.via = 'pay'), '[]') AS paid,
              coalesce(current_setting('cella.actor', true), '') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`,
      [member],
    )
    const r = rows[0]
    return {
      theirs: {
        plans: new Map(r.plans.map((x) => [x.member, x])),
        // What each spread before committed to only the log keeps.
        spreads: new Map(),
        withheld: new Map(r.withheld.map((x) => [`${x.month} ${x.member}`, x])),
        paid: new Map(r.paid.map((x) => [`${x.entry} ${x.member}`, x])),
      },
      by: { actor: r.actor, today: r.today },
    }
  },

  async appendPlan(next, each) {
    await tx.query(
      `INSERT INTO account_membership_payslip_transaction.plan (member, instalments, currency, each, since, prior)
       VALUES ($1, $2, $3, cella.amount($4), $5::date, $6)
       ON CONFLICT (member) DO UPDATE SET instalments = EXCLUDED.instalments, currency = EXCLUDED.currency, each = EXCLUDED.each, since = EXCLUDED.since, prior = EXCLUDED.prior`,
      [next.member, next.instalments, next.currency, each, next.since, next.prior],
    )
  },
})
