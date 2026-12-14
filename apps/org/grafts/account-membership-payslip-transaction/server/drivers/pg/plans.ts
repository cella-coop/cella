import type { Db } from '@cella/org-db'
import type { Open, Plans } from '../../ports/index.ts'

// The Plans port over `account_membership_payslip_transaction.*`, on a
// write's transaction.
export const postgres: Open = (tx: Db): Plans => ({
  async owed(member, instalments) {
    // In the currency of the subscription it pays.
    const { rows } = await tx.query<{ each: string | null; currency: string; circle: string | null }>(
      `SELECT (SELECT (c.unpaid + $2 - 1) / $2 FROM account_membership_transaction.called c WHERE c.member = $1 AND c.unpaid > 0) AS each,
              coalesce((SELECT s.currency FROM account_membership_transaction.subscription s WHERE s.member = $1), cella.base()) AS currency,
              (SELECT a.circle FROM account_membership_transaction.called c JOIN account.account a ON a.code = c.account WHERE c.member = $1) AS circle`,
      [member, instalments],
    )
    return rows[0]
  },

  async spread(member, instalments, each, currency) {
    await tx.query(
      `INSERT INTO account_membership_payslip_transaction.plan (member, instalments, currency, each, since, prior)
       VALUES ($1, $2, $4, cella.amount($3), cella.verdict_date(),
               (SELECT count(*) FROM account_membership_payslip_transaction.withheld w WHERE w.member = $1))
       ON CONFLICT (member) DO UPDATE SET instalments = EXCLUDED.instalments, currency = EXCLUDED.currency, each = EXCLUDED.each, since = EXCLUDED.since, prior = EXCLUDED.prior`,
      [member, instalments, each, currency],
    )
  },
})
