import type { Db } from '@cella/org-db'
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

  async credited(distribution, member) {
    const { rows } = await tx.query('SELECT 1 FROM account_membership_returns_transaction.credit WHERE distribution = $1 AND member = $2', [distribution, member])
    return rows.length > 0
  },

  // In the distribution's currency, which its parts are in.
  async credit(c) {
    const { rows } = await tx.query<{ currency: string }>(
      `INSERT INTO account_membership_returns_transaction.credit (distribution, member, account, shares, currency, amount, until, entry)
       VALUES ($1, $2, $3, $4, coalesce((SELECT d.currency FROM returns.distribution d WHERE d.id = $1), cella.base()), cella.amount($5), $6, $7)
       RETURNING currency`,
      [c.distribution, c.member, c.account, c.shares, c.cents, c.until, c.entry],
    )
    return rows[0].currency
  },

  async employable(distribution) {
    const { rows } = await tx.query<{ member: string }>('SELECT member FROM account_membership_returns_transaction.employable($1)', [distribution])
    return rows.map((r) => r.member)
  },
})
