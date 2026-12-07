import type { Outcome } from '@cella/org-actions'
import { whole, done, plus, personal, refusal, write, type Deps, type Done, type Write } from '@cella/org-db'
import type { actions } from '@cella/org-account/models'
import { codes, logged, record } from '@cella/org-transaction/api'
import type { Entry, Line } from '@cella/org-transaction/models'
import type { Withdraw, Withdrawn } from '../models/capital.ts'

type Op = 'account:capital:withdraw' | 'account:own:withdraw'

// An associate who left has their capital withdrawn, on the verdict date:
// what their capital accounts hold moves to 4567, owed them, what they
// had not paid of their subscription is cancelled, 1012 debited and 4562
// credited, and their repayments are drawn up as the statutes' clauses
// governing the day they exited say, whatever day it settles, the capital
// divided evenly among them to the cent.
// `account_membership_transaction.withdraws` decides: they left, by their
// own withdrawal where it is their own, once, and the entry and the
// repayments are exactly that;
// account-transaction's guard, that the month is open.
// It empties every capital account the member holds, so they are of one
// circle, the circle the payload names, read from them, which the guards
// read: a withdrawal changes accounts of one circle, so the circle it
// names covers them all, and `withdraws` refuses one whose accounts span
// several, naming them; there the payload names the first. A member who
// holds no capital account is refused before.
export function withdrawing(input: Withdraw, op: Op = 'account:capital:withdraw'): Write<Withdrawn> {
  // The entry it posts and the repayments it draws up, which its payload
  // keeps for its fold.
  let posting: Entry | null = null
  let drawn: { n: number; due: string; cents: number }[] = []
  return {
    op,
    request: input,
    state: async (tx) => {
      const held = await tx.query<{ account: string; cents: string }>(
        `SELECT a.code AS account, b.cents
         FROM account.account a
         JOIN LATERAL (
           SELECT coalesce(sum(CASE l.side WHEN 'credit' THEN cella.minor(l.amount) ELSE -cella.minor(l.amount) END), 0)::bigint AS cents
           FROM transaction.line l WHERE l.account = a.code
         ) b ON b.cents > 0
         WHERE a.holder = $1 AND a.parent = account.code('paid-capital')
         ORDER BY a.code`,
        [input.member],
      )
      const { rows } = await tx.query<{ day: string; unpaid: string | null; currency: string; circle: string | null }>(
        `SELECT to_char(cella.verdict_date(), 'YYYY-MM-DD') AS day,
                (SELECT greatest(c.unpaid, 0) FROM account_membership_transaction.called c WHERE c.member = $1) AS unpaid,
                coalesce((SELECT s.currency FROM account_membership_transaction.subscription s WHERE s.member = $1), cella.base()) AS currency,
                (SELECT min(a.circle) FROM account.account a WHERE a.holder = $1 AND a.parent = account.code('paid-capital')) AS circle`,
        [input.member],
      )
      const owed = plus(...held.rows.map((r) => whole(r.cents)))
      const cancelled = whole(rows[0].unpaid ?? 0)
      const at = await codes(tx, ['capital-repayable', 'capital-unpaid', 'capital-called'])
      const lines: Line[] = [
        ...held.rows.map((r) => ({ account: r.account, side: 'debit' as const, cents: whole(r.cents), person: input.member })),
        ...(owed > 0 ? [{ account: at['capital-repayable'], side: 'credit' as const, cents: owed, person: input.member }] : []),
        ...(cancelled > 0
          ? [
              { account: at['capital-unpaid'], side: 'debit' as const, cents: cancelled, person: input.member },
              { account: at['capital-called'], side: 'credit' as const, cents: cancelled, person: input.member },
            ]
          : []),
      ]
      const circle = rows[0].circle
      if (!circle) {
        throw refusal(`${input.member} holds no capital account`)
      }
      if (!lines.length) {
        throw new Error(`${input.member} holds and owes no capital to withdraw`)
      }
      posting = { date: rows[0].day, label: `Capital to repay, ${input.member}`, lines }
      const { entry } = await record(tx, posting)
      if (cancelled > 0) {
        await tx.query('UPDATE account_membership_transaction.subscription SET cancelled = cella.amount($2) WHERE member = $1', [input.member, cancelled])
      }
      const made = owed > 0
        ? await tx.query(
            `INSERT INTO account_membership_transaction.repayment (member, n, due, currency, amount)
             SELECT $1, r.n, r.due, $3, cella.amount((cella.allocate(cella.amount($2), array_fill(1::bigint, ARRAY[t.repayments])))[r.n])
             FROM membership.member m
             CROSS JOIN LATERAL account.repayments(account.capital_for(m.exited), m.exited) r
             JOIN account.terms t ON t.id = account.capital_for(m.exited)
             WHERE m.address = $1`,
            [input.member, owed, rows[0].currency],
          )
        : { rowCount: 0 }
      await tx.query('INSERT INTO account_membership_transaction.withdrawal (member, entry) VALUES ($1, $2)', [input.member, entry])
      drawn = (
        await tx.query<{ n: number; due: string; cents: string }>(
          `SELECT n, to_char(due, 'YYYY-MM-DD') AS due, cella.minor(amount) AS cents
           FROM account_membership_transaction.repayment WHERE member = $1 ORDER BY n`,
          [input.member],
        )
      ).rows.map((r) => ({ n: r.n, due: r.due, cents: whole(r.cents) }))
      return { member: input.member, currency: rows[0].currency, owed, cancelled, repayments: made.rowCount ?? 0, entry, circle }
    },
    // What the associate held and had not paid is theirs: the log keeps
    // what the exit cancelled as its commitment and the entry's lines as
    // theirs (`logged`), never what it owes them, and the repayments as
    // drawn up, each logged as given, as its repayment is.
    payload: (v) => ({
      member: v.member,
      entry: v.entry,
      currency: v.currency,
      ...(input.motion ? { motion: input.motion } : {}),
      cancelled: v.cancelled > 0 ? personal('account_membership_transaction.subscription.cancelled', v.member, v.cancelled) : null,
      repayments: drawn,
      ...(posting ? { posting: logged(posting) } : {}),
      circle: v.circle,
    }),
  }
}

export async function withdraw(input: Withdraw, deps: Deps): Promise<Outcome<(typeof actions)['account:capital:withdraw'], Withdrawn>> {
  return write(deps, withdrawing(input))
}

// The same withdrawal as the associate's own, once they withdrew by their
// right, citing no motion; that they are the actor is `account.owns`.
export async function withdrawOwn(input: { member: string }, deps: Deps): Promise<Outcome<(typeof actions)['account:own:withdraw'], Withdrawn>> {
  return write(deps, withdrawing({ member: input.member }, 'account:own:withdraw'))
}

// Whether the associate holds or owes capital to withdraw.
async function holds(deps: Deps, member: string): Promise<boolean> {
  const { rows } = await deps.db.query<{ any: boolean }>('SELECT account_membership_transaction.holds($1) AS any', [member])
  return Boolean(rows[0]?.any)
}

// What follows an exit: the associate's capital withdrawn, a write of its
// own signed by whoever signed the exit, citing the motion that excluded
// them, or as their own where they withdrew. Where no terms govern the
// exit, or they hold and owe nothing, nothing is drawn up and no write is
// made: their capital stays frozen where it is.
export async function withdrawn(request: unknown, deps: Deps): Promise<Done[]> {
  const { member, motion } = request as { member: string; motion: string }
  if (!(await holds(deps, member))) {
    return []
  }
  const input = { member, motion }
  return [done('account:capital:withdraw', await withdraw(input, deps))]
}

export async function withdrawnOwn(request: unknown, deps: Deps): Promise<Done[]> {
  const { member } = request as { member: string }
  if (!(await holds(deps, member))) {
    return []
  }
  const input = { member }
  return [done('account:own:withdraw', await withdrawOwn(input, deps))]
}
