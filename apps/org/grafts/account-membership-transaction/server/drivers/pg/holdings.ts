import { whole, type Db } from '@cella/org-db'
import type { Line } from '@cella/org-transaction/models'
import type { DrawMade, PaidIn, RepaymentDue, Subscription, Withdrawal } from '../../../shared/models/evolve.ts'
import type { By, Drawing, Holdings, Leaving, Open, Paying, Repaying, Subscribing } from '../../ports/index.ts'

// The member's rows as evolve holds them, each personal amount left out,
// which the write knows, and its commitment, which the log keeps.
type Rows = { subscriptions: Subscription[]; paid: PaidIn[]; draws: DrawMade[]; repayments: RepaymentDue[]; withdrawals: Withdrawal[] } & By

// The Holdings port over `account_membership_transaction.*` and the
// capital accounts it posts to.
export const postgres: Open = (tx: Db): Holdings => ({
  // Who writes, as the write's transaction reads it (`write` sets it; the
  // notary's `cella.actor()` names them only as it judges), and the
  // verdict date.
  async load(member) {
    const { rows } = await tx.query<Rows>(
      `SELECT coalesce((SELECT json_agg(json_build_object('member', s.member, 'account', s.account, 'shares', s.shares, 'entry', s.entry, 'currency', s.currency,
                                                'amount', cella.minor(s.amount), 'cancelled', NULL))
                         FROM account_membership_transaction.subscription s WHERE s.member = $1), '[]') AS subscriptions,
              coalesce((SELECT json_agg(json_build_object('entry', p.entry, 'member', p.member, 'currency', p.currency, 'via', p.via, 'committed', NULL))
                         FROM account_membership_transaction.paid p WHERE p.member = $1), '[]') AS paid,
              coalesce((SELECT json_agg(json_build_object('entry', d.entry, 'member', d.member, 'currency', d.currency, 'committed', NULL))
                         FROM account_membership_transaction.draw d WHERE d.member = $1), '[]') AS draws,
              coalesce((SELECT json_agg(json_build_object('member', r.member, 'n', r.n, 'due', to_char(r.due, 'YYYY-MM-DD'), 'currency', r.currency,
                                                'amount', cella.minor(r.amount), 'entry', r.entry, 'paid', to_char(r.paid, 'YYYY-MM-DD')) ORDER BY r.n)
                         FROM account_membership_transaction.repayment r WHERE r.member = $1), '[]') AS repayments,
              coalesce((SELECT json_agg(json_build_object('member', w.member, 'entry', w.entry))
                         FROM account_membership_transaction.withdrawal w WHERE w.member = $1), '[]') AS withdrawals,
              coalesce(current_setting('cella.actor', true), '') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`,
      [member],
    )
    const r = rows[0]
    return {
      theirs: {
        subscriptions: new Map(r.subscriptions.map((x) => [x.member, { ...x, amount: whole(x.amount, true) }])),
        paid: new Map(r.paid.map((x) => [`${x.entry} ${x.member}`, x])),
        draws: new Map(r.draws.map((x) => [x.entry, x])),
        repayments: new Map(r.repayments.map((x) => [`${x.member} ${x.n}`, { ...x, amount: whole(x.amount) }])),
        withdrawals: new Map(r.withdrawals.map((x) => [x.member, x])),
      },
      by: { actor: r.actor, today: r.today },
    }
  },

  async loadDraw(member) {
    // In the currency of the member's allowance, the coop's base where
    // none is granted; the circle of the capital account their
    // subscription opened, else, where they hold one without, the first
    // they hold by code.
    const { rows } = await tx.query<Drawing>(
      `SELECT to_char(cella.verdict_date(), 'YYYY-MM-DD') AS day,
              coalesce((SELECT a.currency FROM account_membership.allowance a WHERE a.member = $1), cella.base()) AS currency,
              (SELECT a.circle FROM account.accounts a LEFT JOIN account_membership_transaction.subscription s ON s.account = a.code
               WHERE a.holder = $1 AND a.parent = account.code('paid-capital') ORDER BY s.account IS NULL, a.code LIMIT 1) AS circle`,
      [member],
    )
    return rows[0]
  },

  async appendDraw(next, cents) {
    await tx.query(
      `INSERT INTO account_membership_transaction.draw (entry, member, currency, amount) VALUES ($1, $2, $3, cella.amount($4))`,
      [next.entry, next.member, next.currency, cents],
    )
  },

  async loadPay(member) {
    const { rows } = await tx.query<Paying>(
      `SELECT to_char(cella.verdict_date(), 'YYYY-MM-DD') AS day,
              (SELECT c.account FROM account_membership_transaction.called c WHERE c.member = $1) AS account,
              coalesce((SELECT s.currency FROM account_membership_transaction.subscription s WHERE s.member = $1), cella.base()) AS currency,
              (SELECT a.circle FROM account_membership_transaction.called c JOIN account.accounts a ON a.code = c.account WHERE c.member = $1) AS circle`,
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

  async appendPaid(next, cents) {
    const { rowCount } = await tx.query(
      `INSERT INTO account_membership_transaction.paid (entry, member, currency, amount, via) VALUES ($1, $2, $3, cella.amount($4), $5) ON CONFLICT DO NOTHING`,
      [next.entry, next.member, next.currency, cents, next.via],
    )
    return rowCount === 1
  },

  async loadRepay(member, n) {
    const { rows } = await tx.query<Repaying>(
      `SELECT to_char(cella.verdict_date(), 'YYYY-MM-DD') AS day,
              (SELECT cella.minor(r.amount) FROM account_membership_transaction.repayment r
               WHERE r.member = $1 AND r.n = $2 AND r.paid IS NULL) AS cents,
              coalesce((SELECT r.currency FROM account_membership_transaction.repayment r
                        WHERE r.member = $1 AND r.n = $2), cella.base()) AS currency,
              EXISTS (SELECT FROM account_membership_transaction.repayment r WHERE r.member = $1 AND r.n = $2) AS drawn,
              (SELECT min(a.circle) FROM account.accounts a WHERE a.holder = $1 AND a.parent = account.code('paid-capital')) AS circle`,
      [member, n],
    )
    return rows[0]
  },

  async appendRepaid(next) {
    const { rowCount } = await tx.query(
      'UPDATE account_membership_transaction.repayment SET entry = $3, paid = $4::date WHERE member = $1 AND n = $2 AND paid IS NULL',
      [next.member, next.n, next.entry, next.paid],
    )
    return rowCount === 1
  },

  async loadSubscribe(member) {
    const { rows } = await tx.query<Subscribing>(
      `SELECT to_char(cella.verdict_date(), 'YYYY-MM-DD') AS day, m.shares, p.name,
              account_membership.value(cella.verdict_date()) AS value,
              coalesce((SELECT t.currency FROM account.adopted t WHERE t.id = account.capital_for(cella.verdict_date())), cella.base()) AS currency,
              account.subscribe_flaw(m.shares, cella.verdict_date()) AS flaw,
              account.code('paid-capital') AS parent
       FROM membership.roster m JOIN person.person p ON p.address = m.address
       WHERE m.address = $1`,
      [member],
    )
    return rows[0]
  },

  // In the currency of the capital terms governing the day, which price
  // the shares.
  async appendSubscription(next) {
    const { rowCount } = await tx.query(
      `INSERT INTO account_membership_transaction.subscription (member, account, shares, entry, currency, amount)
       VALUES ($1, $2, $3, $4, $5, cella.amount($6)) ON CONFLICT DO NOTHING`,
      [next.member, next.account, next.shares, next.entry, next.currency, next.amount],
    )
    return rowCount === 1
  },

  async loadHeld(member) {
    const { rows } = await tx.query<{ account: string; cents: string }>(
      `SELECT a.code AS account, b.cents
       FROM account.accounts a
       JOIN LATERAL (
         SELECT coalesce(sum(CASE l.side WHEN 'credit' THEN cella.minor(l.amount) ELSE -cella.minor(l.amount) END), 0)::bigint AS cents
         FROM transaction.lines l WHERE l.account = a.code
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
              (SELECT min(a.circle) FROM account.accounts a WHERE a.holder = $1 AND a.parent = account.code('paid-capital')) AS circle`,
      [member],
    )
    return rows[0]
  },

  async loadRepayments(member, owed) {
    const { rows } = await tx.query<{ n: number; due: string; cents: string }>(
      `SELECT r.n, to_char(r.due, 'YYYY-MM-DD') AS due, (cella.allocate(cella.amount($2), array_fill(1::bigint, ARRAY[t.repayments])))[r.n] AS cents
       FROM membership.roster m
       CROSS JOIN LATERAL account.repayments(account.capital_for(m.exited), m.exited) r
       JOIN account.adopted t ON t.id = account.capital_for(m.exited)
       WHERE m.address = $1
       ORDER BY r.n`,
      [member, owed],
    )
    return rows
  },

  async appendWithdrawal(next, cancelled, repayments) {
    const { rowCount } = await tx.query('INSERT INTO account_membership_transaction.withdrawal (member, entry) VALUES ($1, $2) ON CONFLICT DO NOTHING', [next.member, next.entry])
    if (rowCount !== 1) {
      return false
    }
    if (cancelled > 0) {
      await tx.query('UPDATE account_membership_transaction.subscription SET cancelled = cella.amount($2) WHERE member = $1', [next.member, cancelled])
    }
    if (repayments.length > 0) {
      await tx.query(
        `INSERT INTO account_membership_transaction.repayment (member, n, due, currency, amount)
         SELECT r.member, r.n, r.due, r.currency, cella.amount(r.amount) FROM jsonb_to_recordset($1) AS r (member text, n integer, due date, currency text, amount bigint)`,
        [JSON.stringify(repayments)],
      )
    }
    return true
  },

  async holds(member) {
    const { rows } = await tx.query<{ any: boolean }>('SELECT account_membership_transaction.holds($1) AS any', [member])
    return Boolean(rows[0]?.any)
  },
})
