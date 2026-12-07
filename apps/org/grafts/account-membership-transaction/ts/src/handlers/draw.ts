import type { Outcome } from '@cella/org-actions'
import { personal, refusal, write, type Deps } from '@cella/org-db'
import type { actions } from '@cella/org-account/models'
import { codes, logged, record } from '@cella/org-transaction/api'
import type { Entry } from '@cella/org-transaction/models'
import type { Draw, Drawn } from '../models/draw.ts'

const op = 'account:account:draw' satisfies keyof typeof actions

// A member draws on their own account: the bank pays them, 455 debited
// and 512 credited, on the verdict date, and the draw is theirs.
// `account_membership_transaction.draws` decides: their own, active, not
// frozen, within what is left of their draw limit, and nothing else.
// It posts to the coop's own accounts alone, so the payload names the
// circle of the member's capital account it draws on, read from it, which
// the guards read: the one their subscription opened, else, where they
// hold one without, the first they hold by code. A member who holds no
// capital account is refused before, in `draws`' words.
export async function draw(input: Draw, deps: Deps): Promise<Outcome<(typeof actions)[typeof op], Drawn>> {
  // The entry it posts, which its payload keeps for its fold.
  let posting: Entry | null = null
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      // In the currency of the member's allowance, the coop's base where
      // none is granted: the entry's as the draw's, so the journal, held
      // to the base, never books it as another.
      const { rows } = await tx.query<{ day: string; currency: string; circle: string | null }>(
        `SELECT to_char(cella.verdict_date(), 'YYYY-MM-DD') AS day,
                coalesce((SELECT a.currency FROM account_membership.allowance a WHERE a.member = $1), cella.base()) AS currency,
                (SELECT a.circle FROM account.account a LEFT JOIN account_membership_transaction.subscription s ON s.account = a.code
                 WHERE a.holder = $1 AND a.parent = account.code('paid-capital') ORDER BY s.account IS NULL, a.code LIMIT 1) AS circle`,
        [input.member],
      )
      const { day, currency, circle } = rows[0]
      if (!circle) {
        throw refusal(`${input.member} holds no capital account`)
      }
      const at = await codes(tx, ['member-current', 'bank'])
      posting = {
        date: day,
        label: 'Draw on a member’s account',
        lines: [
          { account: at['member-current'], side: 'debit', cents: input.cents, person: input.member },
          { account: at.bank, side: 'credit', cents: input.cents, person: input.member },
        ],
        currency,
      }
      const { entry } = await record(tx, posting)
      await tx.query(`INSERT INTO account_membership_transaction.draw (entry, member, currency, amount) VALUES ($1, $2, $3, cella.amount($4))`, [
        entry,
        input.member,
        currency,
        input.cents,
      ])
      return { member: input.member, currency, amount: input.cents, entry, circle }
    },
    // The amount is the member's capital: the log keeps its commitment,
    // and its lines', which are theirs (`logged`).
    payload: (v) => ({ ...v, amount: personal('account_membership_transaction.draw.amount', v.member, v.amount), ...(posting ? { posting: logged(posting) } : {}) }),
  })
}
