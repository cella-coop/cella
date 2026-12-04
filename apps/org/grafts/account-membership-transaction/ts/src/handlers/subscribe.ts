import type { Outcome } from '@cella/org-actions'
import { whole, done, personal, write, type Deps, type Done, type Write } from '@cella/org-db'
import type { actions } from '@cella/org-account/models'
import { holding } from '@cella/org-account/api'
import { codes, logged, record } from '@cella/org-transaction/api'
import type { Entry } from '@cella/org-transaction/models'
import type { Subscribe, Subscribed } from '../models/capital.ts'

const op = 'account:capital:subscribe' satisfies keyof typeof actions

// A member admitted subscribes their shares, on the verdict date: their
// capital account opens under 1013, next in the chart, by the account
// feat's `holding`, and their shares at the share's value are called,
// 4562 debited and 1012 credited, through the journal's `record`.
// `account_membership_transaction.subscribes` decides: they are active,
// their shares sound by `account.subscribe_flaw`, at least the statutes'
// minimum and their month open, and the entry is exactly the
// subscription.
export function subscribing(input: Subscribe): Write<Subscribed> {
  // The entry it posts, the account's label and the parent it sits
  // under, the code paid-capital had when it was written, which its
  // payload keeps for its fold.
  let posting: Entry | null = null
  let label = ''
  let parent = ''
  return {
    op,
    request: input,
    state: async (tx) => {
      const { rows } = await tx.query<{ day: string; shares: number; name: string; value: string | null; currency: string; flaw: string | null; parent: string }>(
        `SELECT to_char(cella.verdict_date(), 'YYYY-MM-DD') AS day, m.shares, p.name,
                account_membership.value(cella.verdict_date()) AS value,
                coalesce((SELECT t.currency FROM account.terms t WHERE t.id = account.capital_for(cella.verdict_date())), cella.base()) AS currency,
                account.subscribe_flaw(m.shares, cella.verdict_date()) AS flaw,
                account.code('paid-capital') AS parent
         FROM membership.member m JOIN person.person p ON p.address = m.address
         WHERE m.address = $1`,
        [input.member],
      )
      const m = rows[0]
      // Nothing prices their shares, or the terms or the month refuse
      // them (`account.subscribe_flaw`): nothing is written, and the guard
      // refuses, saying what would let it settle.
      if (!m || m.value === null || m.shares === 0 || m.flaw !== null) {
        return { member: input.member, account: '', shares: m?.shares ?? 0, currency: m?.currency ?? '', amount: 0, entry: '' }
      }
      const cents = m.shares * whole(m.value)
      label = `Capital — ${m.name}`
      parent = m.parent
      const account = await holding(tx, { holder: input.member, parent, label })
      const at = await codes(tx, ['capital-called', 'capital-unpaid'])
      posting = {
        date: m.day,
        label: `Capital subscribed and called, ${account}`,
        lines: [
          { account: at['capital-called'], side: 'debit', cents },
          { account: at['capital-unpaid'], side: 'credit', cents },
        ],
        currency: m.currency,
      }
      const { entry } = await record(tx, posting)
      // In the currency of the capital terms governing the day, which
      // price the shares.
      await tx.query(
        `INSERT INTO account_membership_transaction.subscription (member, account, shares, entry, currency, amount)
         VALUES ($1, $2, $3, $4, $6, cella.amount($5))`,
        [input.member, account, m.shares, entry, cents, m.currency],
      )
      return { member: input.member, account, shares: m.shares, currency: m.currency, amount: cents, entry }
    },
    payload: (v) => ({
      ...v,
      motion: input.motion,
      ...(posting ? { posting: logged(posting), label: personal('account.account.label', v.member, label), parent } : {}),
    }),
  }
}

export async function subscribe(input: Subscribe, deps: Deps): Promise<Outcome<(typeof actions)[typeof op], Subscribed>> {
  return write(deps, subscribing(input))
}

// What follows an admission, whichever write admits: the member's
// subscription, an effect in the admission's transaction citing it, and
// one the admission requires, so a subscription refused forgoes the
// admission with it. Where the terms or the month refuse the shares on
// the verdict date, the subscription writes nothing and its guard refuses
// it, saying why.
export async function subscribed(request: unknown, deps: Deps): Promise<Done[]> {
  const { member, motion } = request as { member: string; motion: string }
  return [done(op, await subscribe({ member, motion }, deps))]
}
