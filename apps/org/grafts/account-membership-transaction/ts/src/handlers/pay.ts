import type { Outcome } from '@cella/org-actions'
import { whole, personal, refusal, write, type Deps, type Write } from '@cella/org-db'
import type { actions } from '@cella/org-account/models'
import { logged, record } from '@cella/org-transaction/api'
import type { Entry, Line } from '@cella/org-transaction/models'
import type { Paid, Pay } from '../models/capital.ts'

const op = 'account:capital:pay' satisfies keyof typeof actions

// An associate pays in on their subscription from the bank: 512 debited
// and 4562 credited, and what it pays moved from 1012 to their capital
// account, on the verdict date. `account_membership_transaction.pays`
// decides: never more than they owe, and nothing else in the entry.
// The payload names the circle of the capital account it credits, their
// subscription's, read from it, which the guards read; a member with no
// subscription to pay is refused before, in `pays`' words.
export function paying(input: Pay): Write<Paid> {
  // The entry it posts, which its payload keeps for its fold.
  let posting: Entry | null = null
  return {
    op,
    request: input,
    state: async (tx) => {
      const { rows } = await tx.query<{ day: string; account: string | null; currency: string; circle: string | null }>(
        `SELECT to_char(cella.verdict_date(), 'YYYY-MM-DD') AS day,
                (SELECT c.account FROM account_membership_transaction.called c WHERE c.member = $1) AS account,
                coalesce((SELECT s.currency FROM account_membership_transaction.subscription s WHERE s.member = $1), cella.base()) AS currency,
                (SELECT a.circle FROM account_membership_transaction.called c JOIN account.account a ON a.code = c.account WHERE c.member = $1) AS circle`,
        [input.member],
      )
      const { day, account, currency, circle } = rows[0]
      if (!account || !circle) {
        throw refusal(`${input.member} has no subscription to pay`)
      }
      const lines = await tx.query<{ account: string; side: Line['side']; cents: string }>(
        'SELECT account, side, cents FROM account_membership_transaction.paying($1, $2)',
        [account, input.cents],
      )
      posting = {
        date: day,
        label: 'Capital paid in',
        lines: lines.rows.map((l) => ({ account: l.account, side: l.side, cents: whole(l.cents), person: input.member })),
        currency,
      }
      const { entry } = await record(tx, posting)
      await tx.query(
        `INSERT INTO account_membership_transaction.paid (entry, member, currency, amount, via) VALUES ($1, $2, $4, cella.amount($3), 'bank')`,
        [entry, input.member, input.cents, currency],
      )
      return { member: input.member, currency, amount: input.cents, entry, circle }
    },
    // The amount is the member's capital: the log keeps its commitment,
    // and its lines', which are theirs (`logged`).
    payload: (v) => ({ ...v, amount: personal('account_membership_transaction.paid.amount', v.member, v.amount), ...(posting ? { posting: logged(posting) } : {}) }),
  }
}

export async function pay(input: Pay, deps: Deps): Promise<Outcome<(typeof actions)[typeof op], Paid>> {
  return write(deps, paying(input))
}
