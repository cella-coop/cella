import type { Outcome } from '@cella/org-actions'
import { refusal, whole, write, type Deps } from '@cella/org-db'
import type { actions } from '@cella/org-account/models'
import { codes, logged, record } from '@cella/org-transaction/api'
import type { Entry } from '@cella/org-transaction/models'
import type { Repaid, Repay } from '../models/capital.ts'

const op = 'account:capital:repay' satisfies keyof typeof actions

// Repays a departed associate's capital, one repayment: the bank pays
// what it says, 4567 debited and 512 credited, on the verdict date, and
// the repayment is paid. `account_membership_transaction.repays` decides: it
// has fallen due, every one before it is paid, and it is paid once.
// It posts to the coop's own accounts alone, so the payload names the
// circle of the departed member's capital accounts it repays, read from
// them, which the guards read: of one circle all, as their withdrawal
// held them. A repayment not drawn up is refused before, in `repays`'
// words, as is one of a member who holds no capital account.
export async function repay(input: Repay, deps: Deps): Promise<Outcome<(typeof actions)[typeof op], Repaid>> {
  // The entry it posts, which its payload keeps for its fold.
  let posting: Entry | null = null
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const { rows } = await tx.query<{ day: string; cents: string | null; currency: string; drawn: boolean; circle: string | null }>(
        `SELECT to_char(cella.verdict_date(), 'YYYY-MM-DD') AS day,
                (SELECT cella.minor(r.amount) FROM account_membership_transaction.repayment r
                 WHERE r.member = $1 AND r.n = $2 AND r.paid IS NULL) AS cents,
                coalesce((SELECT r.currency FROM account_membership_transaction.repayment r
                          WHERE r.member = $1 AND r.n = $2), cella.base()) AS currency,
                EXISTS (SELECT FROM account_membership_transaction.repayment r WHERE r.member = $1 AND r.n = $2) AS drawn,
                (SELECT min(a.circle) FROM account.account a WHERE a.holder = $1 AND a.parent = account.code('paid-capital')) AS circle`,
        [input.member, input.n],
      )
      const { day, cents, currency, drawn, circle } = rows[0]
      if (!drawn) {
        throw refusal(`${input.member} has no repayment ${input.n}`)
      }
      if (!circle) {
        throw refusal(`${input.member} holds no capital account`)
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
      await tx.query(
        'UPDATE account_membership_transaction.repayment SET entry = $3, paid = cella.verdict_date() WHERE member = $1 AND n = $2',
        [input.member, input.n, entry],
      )
      return { member: input.member, n: input.n, currency, amount: whole(cents), entry, circle }
    },
    payload: (v) => ({ ...v, ...(posting ? { posting: logged(posting) } : {}) }),
  })
}
