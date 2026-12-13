import type { Outcome } from '@cella/org-actions'
import { whole, personal, refusal, write, type Deps, type Write } from '@cella/org-db'
import type { actions } from '@cella/org-account/models'
import { logged, record } from '@cella/org-transaction/api'
import type { Entry } from '@cella/org-transaction/models'
import type { Paid, Pay } from '../../shared/models/capital.ts'
import type { Open } from '../ports/index.ts'

const op = 'account:capital:pay' satisfies keyof typeof actions

// An associate pays in on their subscription from the bank: 512 debited
// and 4562 credited, and what it pays moved from 1012 to their capital
// account, on the verdict date. `account_membership_transaction.pays`
// decides: never more than they owe, and nothing else in the entry.
// The payload names the circle of the capital account it credits, their
// subscription's, read from it, which the guards read; a member with no
// subscription to pay is refused before, in `pays`' words.
export function paying(input: Pay, open: Open): Write<Paid> {
  // The entry it posts, which its payload keeps for its fold.
  let posting: Entry | null = null
  return {
    op,
    request: input,
    state: async (tx) => {
      const holdings = open(tx)
      const { day, account, currency, circle } = await holdings.loadPay(input.member)
      if (!account || !circle) {
        throw refusal('the member has no subscription to pay')
      }
      const lines = await holdings.payLines(account, input.cents)
      posting = {
        date: day,
        label: 'Capital paid in',
        lines: lines.map((l) => ({ account: l.account, side: l.side, cents: whole(l.cents), person: input.member })),
        currency,
      }
      const { entry } = await record(tx, posting)
      await holdings.appendPaid(entry, input.member, input.cents, currency)
      return { member: input.member, currency, amount: input.cents, entry, circle }
    },
    // The amount is the member's capital: the log keeps its commitment,
    // and its lines', which are theirs (`logged`).
    payload: (v) => ({ ...v, amount: personal('account_membership_transaction.paid.amount', v.member, v.amount), ...(posting ? { posting: logged(posting) } : {}) }),
  }
}

export async function pay(input: Pay, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Paid>> {
  return write(deps, paying(input, open))
}
