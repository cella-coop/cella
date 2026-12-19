import { atomic, call, whole, done, personal, refusal, single, type Called, type Deps, type Done, type Write } from '@cella/org-db'
import { actions } from '@cella/org-returns/models'
import { crediting } from '@cella/org-membership/api'
import { logged, record } from '@cella/org-transaction/api'
import type { Entry } from '@cella/org-transaction/models'
import { words } from '@cella/org-models'
import type { Credited, Employ } from '../../shared/models/returns.ts'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import { shareless } from '../../shared/models/rules.ts'
import type { Open } from '../ports/index.ts'

const op = 'returns:part:employ' satisfies keyof typeof actions

// An associate's part of a distributed split employed in shares, on the
// verdict date: what `account_membership_returns.split` gives it in
// shares is posted through the journal's `record`, 424 (the work share
// owed) debited and their capital account under 1013 credited, recorded
// as their credit, and added to what they hold by the membership feat's
// `crediting`. Its payload names the distribution, the member, the entry
// and the motion, and keeps the credit and the entry for its fold;
// `account_membership_returns_transaction.employs` reads the shares
// from the row this write made and decides, the returns feat's guard
// that the split is distributed, and motion-returns's that the motion
// approved it. The member's credit of the distribution, loaded as evolve
// holds it, evolves by the command read as its domain event, `employed`,
// by the actor on the verdict date, and the credit evolve made is
// appended, refused where another write credited the part since the load.
// One item's write.
export function employing(input: Employ, open: Open): Write<Credited> {
  // The entry it posts, which its payload keeps for its fold.
  let posting: Entry | null = null
  return {
    op,
    request: input,
    state: async (tx) => {
      const credits = open(tx)
      const p = await credits.part(input.distribution, input.member)
      const { theirs, by } = await credits.load(input.distribution, input.member)
      if (theirs.has(`${input.distribution} ${input.member}`)) {
        throw new Error(`the member was credited the shares of their part of ${input.distribution} already`)
      }
      if (!p || !p.account) {
        const { reason, fix } = words(shareless, { distribution: input.distribution })
        throw refusal(reason, fix)
      }
      const cents = whole(p.capital)
      posting = {
        date: p.day,
        label: `Work share ${p.year} employed in shares, ${p.account}`,
        lines: [
          { account: p.owed, side: 'debit', cents, person: input.member },
          { account: p.account, side: 'credit', cents, person: input.member },
        ],
        // In the distribution's currency, as its credit is, so the journal,
        // held to the base, never books it as another.
        currency: p.currency,
      }
      const { entry } = await record(tx, posting)
      const e = event(
        { n: 0, op, actor: by.actor, date: by.today, payload: { distribution: input.distribution, member: input.member, account: p.account, currency: p.currency, until: p.until, entry, posting: logged(posting) }, v: versions },
        p.currency,
      )!
      const next = evolve(theirs, e).get(`${input.distribution} ${input.member}`)!
      if (!(await credits.appendCredit(next, p.shares, cents))) {
        throw refusal(`the member's part of ${input.distribution} was credited since it was read`)
      }
      const holds = await crediting(tx, input.member, p.shares)
      return { ...input, account: p.account, shares: p.shares, currency: next.currency, amount: cents, until: p.until, entry, holds }
    },
    // The shares and their amount are the member's: the log keeps their
    // commitments, and the entry's lines as theirs (`logged`); what they
    // hold after it is the register's, every member's.
    payload: (v) => ({
      distribution: v.distribution,
      member: v.member,
      entry: v.entry,
      motion: v.motion,
      account: v.account,
      currency: v.currency,
      shares: personal('account_membership_returns_transaction.credit.shares', v.member, v.shares),
      amount: personal('account_membership_returns_transaction.credit.amount', v.member, v.amount),
      until: v.until,
      holds: v.holds,
      ...(posting ? { posting: logged(posting) } : {}),
    }),
  }
}

// Associates' parts employed in shares, each standing alone, as the
// returns feat's label declares.
export async function employ(items: readonly Employ[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Credited>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => employing(i, open)))
}

// What follows a distribution: each associate whose part buys shares
// credited them, in turn, each a write of its own signed by whoever
// signed the distribution, the member who approved the split, and citing
// the same motion. A refused one leaves the distribution and every credit
// before it settled, and says why. Where no part buys a share, no write
// is made. An effect writes a call of one.
export async function credited(request: unknown, deps: Deps, open: Open): Promise<Done[]> {
  const { distribution, motion } = request as { distribution: string; motion: string }
  const out: Done[] = []
  for (const member of await open(deps.db).employable(distribution)) {
    out.push(done(op, await single(employ, open)({ distribution, member, motion }, deps)))
  }
  return out
}
