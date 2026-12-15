import type { Db } from '@cella/org-db'
import type { CreditMade } from '../../../shared/models/evolve.ts'
import type { Credits, Open, Part } from '../../ports/index.ts'

// The Credits port over `account_membership_returns_transaction.*` and
// the split it credits.
export const postgres: Open = (tx: Db): Credits => ({
  async part(distribution, member) {
    const { rows } = await tx.query<Part>(
      `SELECT to_char(cella.verdict_date(), 'YYYY-MM-DD') AS day, p.year, (SELECT d.currency FROM returns.distribution d WHERE d.id = p.distribution) AS currency, p.shares, p.capital, to_char(p.until, 'YYYY-MM-DD') AS until,
              (SELECT min(a.code) FROM account.account a WHERE a.holder = p.worker AND a.parent = account.code('paid-capital') AND NOT a.frozen) AS account,
              transaction.code('work-share') AS owed
       FROM account_membership_returns.split p
       WHERE p.distribution = $1 AND p.worker = $2 AND p.shares > 0`,
      [distribution, member],
    )
    return rows[0]
  },

  // Who writes, as the write's transaction reads it (`write` sets it; the
  // notary's `cella.actor()` names them only as it judges), and the
  // verdict date.
  async load(distribution, member) {
    const { rows } = await tx.query<{ credits: CreditMade[]; actor: string; today: string }>(
      `SELECT coalesce((SELECT json_agg(json_build_object('distribution', c.distribution, 'member', c.member, 'account', c.account, 'currency', c.currency,
                                                'until', to_char(c.until, 'YYYY-MM-DD'), 'entry', c.entry, 'shares', NULL, 'amount', NULL))
                         FROM account_membership_returns_transaction.credit c WHERE c.distribution = $1 AND c.member = $2), '[]') AS credits,
              coalesce(current_setting('cella.actor', true), '') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`,
      [distribution, member],
    )
    const r = rows[0]
    return { theirs: new Map(r.credits.map((c) => [`${c.distribution} ${c.member}`, c])), by: { actor: r.actor, today: r.today } }
  },

  async appendCredit(next, shares, cents) {
    const { rowCount } = await tx.query(
      `INSERT INTO account_membership_returns_transaction.credit (distribution, member, account, shares, currency, amount, until, entry)
       VALUES ($1, $2, $3, $4, $5, cella.amount($6), $7::date, $8) ON CONFLICT DO NOTHING`,
      [next.distribution, next.member, next.account, shares, next.currency, cents, next.until, next.entry],
    )
    return rowCount === 1
  },

  async employable(distribution) {
    const { rows } = await tx.query<{ member: string }>('SELECT member FROM account_membership_returns_transaction.employable($1)', [distribution])
    return rows.map((r) => r.member)
  },
})
