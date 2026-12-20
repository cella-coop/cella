import { atomic, call, refusal, whole, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '@cella/org-account/models'
import { codes, logged, record } from '@cella/org-transaction/api'
import type { Entry } from '@cella/org-transaction/models'
import { words } from '@cella/org-models'
import type { Repaid, Repay } from '../../shared/models/capital.ts'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import { undrawn } from '../../shared/models/rules.ts'
import type { Open } from '../ports/index.ts'

const op = 'account:capital:repay' satisfies keyof typeof actions

// Repays a departed associate's capital, one repayment: the bank pays
// what it says, 4567 debited and 512 credited, on the verdict date, and
// the repayment is paid. `account_membership_transaction.repays` decides: it
// has fallen due, every one before it is paid, and it is paid once.
// It posts to the coop's own accounts alone, so the payload names the
// circle of the departed member's capital accounts it repays, read from
// them, which the guards read: of one circle all, as their withdrawal
// held them. A repayment not drawn up is refused before, in `repays`'
// words, as is one of a member who holds no capital account. Once the
// entry is recorded, the member's rows loaded as evolve holds them evolve
// by the command read as its domain event, `repaid`, by the actor on the
// verdict date, which pays the repayment on that day, and the repayment
// evolve made is appended, refused where another write paid it since the
// load. One item's write.
export function repaying(input: Repay, open: Open): Write<Repaid> {
  // The entry it posts, which its payload keeps for its fold.
  let posting: Entry | null = null
  return {
    op,
    request: input,
    state: async (tx) => {
      const holdings = open(tx)
      const { day, cents, currency, drawn, circle } = await holdings.loadRepay(input.member, input.n)
      if (!drawn) {
        const { reason, fix } = words(undrawn, { nth: input.n })
        throw refusal(reason, fix)
      }
      if (!circle) {
        throw refusal('the member holds no capital account')
      }
      if (cents === null) {
        return { member: input.member, n: input.n, currency, amount: 0, entry: null, circle }
      }
      const at = await codes(tx, ['capital-repayable', 'bank'])
      posting = {
        date: day,
        label: `Capital repaid, ${input.n}`,
        lines: [
          { account: at['capital-repayable'], side: 'debit', cents: whole(cents) },
          { account: at.bank, side: 'credit', cents: whole(cents) },
        ],
        currency,
      }
      const { entry } = await record(tx, posting)
      const { theirs, by } = await holdings.load(input.member)
      const e = event({ n: 0, op, actor: by.actor, date: by.today, payload: { member: input.member, n: input.n, entry, currency, posting: logged(posting) }, v: versions }, currency)!
      const next = evolve(theirs, e).repayments.get(`${input.member} ${input.n}`)!
      if (!(await holdings.appendRepaid(next))) {
        throw refusal(`the member's repayment ${input.n} was paid since it was read`)
      }
      return { member: input.member, n: input.n, currency, amount: whole(cents), entry, circle }
    },
    payload: (v) => ({ ...v, ...(posting ? { posting: logged(posting) } : {}) }),
  }
}

// Repays departed associates' capital, a repayment each; a call repaid
// whole or not, as the account feat's label declares.
export async function repay(items: readonly Repay[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Repaid>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => repaying(i, open)))
}
