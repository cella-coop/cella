import { atomic, call, whole, personal, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '@cella/org-account/models'
import { logged, record } from '@cella/org-transaction/api'
import type { Entry } from '@cella/org-transaction/models'
import { words } from '@cella/org-models'
import type { Paid, Pay } from '../../shared/models/capital.ts'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import { unsubscribed } from '../../shared/models/rules.ts'
import type { Open } from '../ports/index.ts'

const op = 'account:capital:pay' satisfies keyof typeof actions

// An associate pays in on their subscription from the bank: 512 debited
// and 4562 credited, and what it pays moved from 1012 to their capital
// account, on the verdict date. `account_membership_transaction.pays`
// decides: never more than they owe, and nothing else in the entry.
// The payload names the circle of the capital account it credits, their
// subscription's, read from it, which the guards read; a member with no
// subscription to pay is refused before, in `pays`' words. Once the
// entry is recorded, the member's rows loaded as evolve holds them evolve
// by the command read as its domain event, `paid`, by the actor on the
// verdict date, and the payment evolve made is appended, refused where
// another write recorded it since the load.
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
        const { reason, fix } = words(unsubscribed, {})
        throw refusal(reason, fix)
      }
      const lines = await holdings.payLines(account, input.cents)
      posting = {
        date: day,
        label: 'Capital paid in',
        lines: lines.map((l) => ({ account: l.account, side: l.side, cents: whole(l.cents), person: input.member })),
        currency,
      }
      const { entry } = await record(tx, posting)
      const { theirs, by } = await holdings.load(input.member)
      const e = event({ n: 0, op, actor: by.actor, date: by.today, payload: { member: input.member, entry, currency, posting: logged(posting) }, v: versions }, currency)!
      const next = evolve(theirs, e).paid.get(`${entry} ${input.member}`)!
      if (!(await holdings.appendPaid(next, input.cents))) {
        throw refusal(`${entry} was recorded as a payment in since it was read`)
      }
      return { member: input.member, currency, amount: input.cents, entry, circle }
    },
    // The amount is the member's capital: the log keeps its commitment,
    // and its lines', which are theirs (`logged`).
    payload: (v) => ({ ...v, amount: personal('account_membership_transaction.paid.amount', v.member, v.amount), ...(posting ? { posting: logged(posting) } : {}) }),
  }
}

// Payments in, each member's standing alone, as the account feat's label
// declares.
export async function pay(items: readonly Pay[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Paid>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => paying(i, open)))
}
