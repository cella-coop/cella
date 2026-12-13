import type { Db } from '@cella/org-db'
import type { Line } from '@cella/org-transaction/models'
import type { Drawing, Holdings, Leaving, Open, Paying, Repaying, Subscribing } from '../../ports/index.ts'

// The Holdings port over `account_membership_transaction.*` and the
// capital accounts it posts to.
export const postgres: Open = (tx: Db): Holdings => ({
  async loadDraw(member) {
    // In the currency of the member's allowance, the coop's base where
    // none is granted; the circle of the capital account their
    // subscription opened, else, where they hold one without, the first
    // they hold by code.
    const { rows } = await tx.query<Drawing>(
      `SELECT to_char(cella.verdict_date(), 'YYYY-MM-DD') AS day,
              coalesce((SELECT a.currency FROM account_membership.allowance a WHERE a.member = $1), cella.base()) AS currency,
              (SELECT a.circle FROM account.account a LEFT JOIN account_membership_transaction.subscription s ON s.account = a.code
               WHERE a.holder = $1 AND a.parent = account.code('paid-capital') ORDER BY s.account IS NULL, a.code LIMIT 1) AS circle`,
      [member],
    )
    return rows[0]
  },

  async appendDraw(entry, member, currency, cents) {
    await tx.query(`INSERT INTO account_membership_transaction.draw (entry, member, currency, amount) VALUES ($1, $2, $3, cella.amount($4))`, [
      entry,
      member,
      currency,
      cents,
    ])
  },

  async loadPay(member) {
    const { rows } = await tx.query<Paying>(
      `SELECT to_char(cella.verdict_date(), 'YYYY-MM-DD') AS day,
              (SELECT c.account FROM account_membership_transaction.called c WHERE c.member = $1) AS account,
              coalesce((SELECT s.currency FROM account_membership_transaction.subscription s WHERE s.member = $1), cella.base()) AS currency,
              (SELECT a.circle FROM account_membership_transaction.called c JOIN account.account a ON a.code = c.account WHERE c.member = $1) AS circle`,
      [member],
    )
    return rows[0]
  },

  async payLines(account, cents) {
    const { rows } = await tx.query<{ account: string; side: Line['side']; cents: string }>(
      'SELECT account, side, cents FROM account_membership_transaction.paying($1, $2)',
      [account, cents],
    )
    return rows
  },

  async appendPaid(entry, member, cents, currency) {
    await tx.query(
      `INSERT INTO account_membership_transaction.paid (entry, member, currency, amount, via) VALUES ($1, $2, $4, cella.amount($3), 'bank')`,
      [entry, member, cents, currency],
    )
  },

  async loadRepay(member, n) {
    const { rows } = await tx.query<Repaying>(
      `SELECT to_char(cella.verdict_date(), 'YYYY-MM-DD') AS day,
              (SELECT cella.minor(r.amount) FROM account_membership_transaction.repayment r
               WHERE r.member = $1 AND r.n = $2 AND r.paid IS NULL) AS cents,
              coalesce((SELECT r.currency FROM account_membership_transaction.repayment r
                        WHERE r.member = $1 AND r.n = $2), cella.base()) AS currency,
              EXISTS (SELECT FROM account_membership_transaction.repayment r WHERE r.member = $1 AND r.n = $2) AS drawn,
              (SELECT min(a.circle) FROM account.account a WHERE a.holder = $1 AND a.parent = account.code('paid-capital')) AS circle`,
      [member, n],
    )
    return rows[0]
  },

  async appendRepaid(member, n, entry) {
    await tx.query('UPDATE account_membership_transaction.repayment SET entry = $3, paid = cella.verdict_date() WHERE member = $1 AND n = $2', [member, n, entry])
  },

  async loadSubscribe(member) {
    const { rows } = await tx.query<Subscribing>(
      `SELECT to_char(cella.verdict_date(), 'YYYY-MM-DD') AS day, m.shares, p.name,
              account_membership.value(cella.verdict_date()) AS value,
              coalesce((SELECT t.currency FROM account.terms t WHERE t.id = account.capital_for(cella.verdict_date())), cella.base()) AS currency,
              account.subscribe_flaw(m.shares, cella.verdict_date()) AS flaw,
              account.code('paid-capital') AS parent
       FROM membership.member m JOIN person.person p ON p.address = m.address
       WHERE m.address = $1`,
      [member],
    )
    return rows[0]
  },

  // In the currency of the capital terms governing the day, which price
  // the shares.
  async appendSubscription(member, account, shares, entry, cents, currency) {
    await tx.query(
      `INSERT INTO account_membership_transaction.subscription (member, account, shares, entry, currency, amount)
       VALUES ($1, $2, $3, $4, $6, cella.amount($5))`,
      [member, account, shares, entry, cents, currency],
    )
  },

  async loadHeld(member) {
    const { rows } = await tx.query<{ account: string; cents: string }>(
      `SELECT a.code AS account, b.cents
       FROM account.account a
       JOIN LATERAL (
         SELECT coalesce(sum(CASE l.side WHEN 'credit' THEN cella.minor(l.amount) ELSE -cella.minor(l.amount) END), 0)::bigint AS cents
         FROM transaction.line l WHERE l.account = a.code
       ) b ON b.cents > 0
       WHERE a.holder = $1 AND a.parent = account.code('paid-capital')
       ORDER BY a.code`,
      [member],
    )
    return rows
  },

  async loadLeave(member) {
    const { rows } = await tx.query<Leaving>(
      `SELECT to_char(cella.verdict_date(), 'YYYY-MM-DD') AS day,
              (SELECT greatest(c.unpaid, 0) FROM account_membership_transaction.called c WHERE c.member = $1) AS unpaid,
              coalesce((SELECT s.currency FROM account_membership_transaction.subscription s WHERE s.member = $1), cella.base()) AS currency,
              (SELECT min(a.circle) FROM account.account a WHERE a.holder = $1 AND a.parent = account.code('paid-capital')) AS circle`,
      [member],
    )
    return rows[0]
  },

  async appendCancelled(member, cents) {
    await tx.query('UPDATE account_membership_transaction.subscription SET cancelled = cella.amount($2) WHERE member = $1', [member, cents])
  },

  async appendRepayments(member, owed, currency) {
    const made = await tx.query(
      `INSERT INTO account_membership_transaction.repayment (member, n, due, currency, amount)
       SELECT $1, r.n, r.due, $3, cella.amount((cella.allocate(cella.amount($2), array_fill(1::bigint, ARRAY[t.repayments])))[r.n])
       FROM membership.member m
       CROSS JOIN LATERAL account.repayments(account.capital_for(m.exited), m.exited) r
       JOIN account.terms t ON t.id = account.capital_for(m.exited)
       WHERE m.address = $1`,
      [member, owed, currency],
    )
    return made.rowCount ?? 0
  },

  async appendWithdrawal(member, entry) {
    await tx.query('INSERT INTO account_membership_transaction.withdrawal (member, entry) VALUES ($1, $2)', [member, entry])
  },

  async loadRepayments(member) {
    const { rows } = await tx.query<{ n: number; due: string; cents: string }>(
      `SELECT n, to_char(due, 'YYYY-MM-DD') AS due, cella.minor(amount) AS cents
       FROM account_membership_transaction.repayment WHERE member = $1 ORDER BY n`,
      [member],
    )
    return rows
  },

  async holds(member) {
    const { rows } = await tx.query<{ any: boolean }>('SELECT account_membership_transaction.holds($1) AS any', [member])
    return Boolean(rows[0]?.any)
  },
})
