import type { Outcome } from '@cella/org-actions'
import { whole, done, plus, personal, refusal, write, type Deps, type Done, type Write } from '@cella/org-db'
import type { actions } from '@cella/org-account/models'
import { codes, logged, record } from '@cella/org-transaction/api'
import type { Entry, Line } from '@cella/org-transaction/models'
import type { Withdraw, Withdrawn } from '../../shared/models/capital.ts'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import type { Open } from '../ports/index.ts'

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
// holds no capital account is refused before. Once the entry is recorded
// and the repayments the terms draw up are read, the member's rows loaded
// as evolve holds them evolve by the command read as its domain event,
// `withdrawn`, by the actor on the verdict date, and the withdrawal and
// the repayments evolve made are appended, with what it cancelled,
// refused where another write withdrew the member since the load.
export function withdrawing(input: Withdraw, open: Open, op: Op = 'account:capital:withdraw'): Write<Withdrawn> {
  // The entry it posts and the repayments it draws up, which its payload
  // keeps for its fold.
  let posting: Entry | null = null
  let drawn: { n: number; due: string; cents: number }[] = []
  return {
    op,
    request: input,
    state: async (tx) => {
      const holdings = open(tx)
      const held = await holdings.loadHeld(input.member)
      const leaving = await holdings.loadLeave(input.member)
      const owed = plus(...held.map((r) => whole(r.cents)))
      const cancelled = whole(leaving.unpaid ?? 0)
      const at = await codes(tx, ['capital-repayable', 'capital-unpaid', 'capital-called'])
      const lines: Line[] = [
        ...held.map((r) => ({ account: r.account, side: 'debit' as const, cents: whole(r.cents), person: input.member })),
        ...(owed > 0 ? [{ account: at['capital-repayable'], side: 'credit' as const, cents: owed, person: input.member }] : []),
        ...(cancelled > 0
          ? [
              { account: at['capital-unpaid'], side: 'debit' as const, cents: cancelled, person: input.member },
              { account: at['capital-called'], side: 'credit' as const, cents: cancelled, person: input.member },
            ]
          : []),
      ]
      const circle = leaving.circle
      if (!circle) {
        throw refusal('the member holds no capital account')
      }
      if (!lines.length) {
        throw new Error('the member holds and owes no capital to withdraw')
      }
      posting = { date: leaving.day, label: `Capital to repay, ${input.member}`, lines }
      const { entry } = await record(tx, posting)
      drawn = owed > 0 ? (await holdings.loadRepayments(input.member, owed)).map((r) => ({ n: r.n, due: r.due, cents: whole(r.cents) })) : []
      const { theirs, by } = await holdings.load(input.member)
      const payload = { member: input.member, entry, currency: leaving.currency, cancelled: null, repayments: drawn, posting: logged(posting) }
      const after = evolve(theirs, event({ n: 0, op, actor: by.actor, date: by.today, payload, v: versions }, leaving.currency)!)
      const repayments = drawn.map((r) => after.repayments.get(`${input.member} ${r.n}`)!)
      if (!(await holdings.appendWithdrawal(after.withdrawals.get(input.member)!, cancelled, repayments))) {
        throw refusal('the member\'s capital was withdrawn since it was read')
      }
      return { member: input.member, currency: leaving.currency, owed, cancelled, repayments: repayments.length, entry, circle }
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

export async function withdraw(input: Withdraw, deps: Deps, open: Open): Promise<Outcome<(typeof actions)['account:capital:withdraw'], Withdrawn>> {
  return write(deps, withdrawing(input, open))
}

// The same withdrawal as the associate's own, once they withdrew by their
// right, citing no motion; that they are the actor is `account.owns`.
export async function withdrawOwn(input: { member: string }, deps: Deps, open: Open): Promise<Outcome<(typeof actions)['account:own:withdraw'], Withdrawn>> {
  return write(deps, withdrawing({ member: input.member }, open, 'account:own:withdraw'))
}

// What follows an exit: the associate's capital withdrawn, a write of its
// own signed by whoever signed the exit, citing the motion that excluded
// them, or as their own where they withdrew. Where no terms govern the
// exit, or they hold and owe nothing, nothing is drawn up and no write is
// made: their capital stays frozen where it is.
export async function withdrawn(request: unknown, deps: Deps, open: Open): Promise<Done[]> {
  const { member, motion } = request as { member: string; motion: string }
  if (!(await open(deps.db).holds(member))) {
    return []
  }
  const input = { member, motion }
  return [done('account:capital:withdraw', await withdraw(input, deps, open))]
}

export async function withdrawnOwn(request: unknown, deps: Deps, open: Open): Promise<Done[]> {
  const { member } = request as { member: string }
  if (!(await open(deps.db).holds(member))) {
    return []
  }
  const input = { member }
  return [done('account:own:withdraw', await withdrawOwn(input, deps, open))]
}
