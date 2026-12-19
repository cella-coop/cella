import { atomic, call, personal, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '@cella/org-account/models'
import { codes, logged, record } from '@cella/org-transaction/api'
import type { Entry } from '@cella/org-transaction/models'
import { words } from '@cella/org-models'
import type { Draw, Drawn } from '../../shared/models/draw.ts'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import { capitalless } from '../../shared/models/rules.ts'
import type { Open } from '../ports/index.ts'

const op = 'account:account:draw' satisfies keyof typeof actions

// A member draws on their own account: the bank pays them, 455 debited
// and 512 credited, on the verdict date, and the draw is theirs.
// `account_membership_transaction.draws` decides: their own, active, not
// frozen, within what is left of their draw limit, and nothing else.
// It posts to the coop's own accounts alone, so the payload names the
// circle of the member's capital account it draws on, read from it, which
// the guards read: the one their subscription opened, else, where they
// hold one without, the first they hold by code. A member who holds no
// capital account is refused before, in `draws`' words. Once the entry
// is recorded, the member's rows loaded as evolve holds them evolve by
// the command read as its domain event, `drew`, by the actor on the
// verdict date, and the draw evolve made is appended: its entry is the
// one this write has just recorded, which no other write holds, so its
// append checks nothing. One item's write.
export function drawing(input: Draw, open: Open): Write<Drawn> {
  // The entry it posts, which its payload keeps for its fold.
  let posting: Entry | null = null
  return {
    op,
    request: input,
    state: async (tx) => {
      const holdings = open(tx)
      // In the currency of the member's allowance, the coop's base where
      // none is granted: the entry's as the draw's, so the journal, held
      // to the base, never books it as another.
      const { day, currency, circle } = await holdings.loadDraw(input.member)
      if (!circle) {
        const { reason, fix } = words(capitalless, {})
        throw refusal(reason, fix)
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
      const { theirs, by } = await holdings.load(input.member)
      const e = event({ n: 0, op, actor: by.actor, date: by.today, payload: { member: input.member, entry, currency, posting: logged(posting) }, v: versions }, currency)!
      const next = evolve(theirs, e).draws.get(entry)!
      await holdings.appendDraw(next, input.cents)
      return { member: input.member, currency, amount: input.cents, entry, circle }
    },
    // The amount is the member's capital: the log keeps its commitment,
    // and its lines', which are theirs (`logged`).
    payload: (v) => ({ ...v, amount: personal('account_membership_transaction.draw.amount', v.member, v.amount), ...(posting ? { posting: logged(posting) } : {}) }),
  }
}

// Draws for members, each on their own account; a call drawn whole or
// not, as the account feat's label declares.
export async function draw(items: readonly Draw[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Drawn>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => drawing(i, open)))
}
