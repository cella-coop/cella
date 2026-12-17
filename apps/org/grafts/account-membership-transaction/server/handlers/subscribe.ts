import { atomic, call, whole, done, personal, refusal, single, type Called, type Deps, type Done, type Write } from '@cella/org-db'
import { actions } from '@cella/org-account/models'
import { holding } from '@cella/org-account/api'
import { codes, logged, record } from '@cella/org-transaction/api'
import type { Entry } from '@cella/org-transaction/models'
import type { Subscribe, Subscribed } from '../../shared/models/capital.ts'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import type { Open } from '../ports/index.ts'

const op = 'account:capital:subscribe' satisfies keyof typeof actions

// A member admitted subscribes their shares, on the verdict date: their
// capital account opens under 1013, next in the chart, by the account
// feat's `holding`, and their shares at the share's value are called,
// 4562 debited and 1012 credited, through the journal's `record`.
// `account_membership_transaction.subscribes` decides: they are active,
// their shares sound by `account.subscribe_flaw`, at least the statutes'
// minimum and their month open, and the entry is exactly the
// subscription. Once the entry is recorded, the member's rows loaded as
// evolve holds them evolve by the command read as its domain event,
// `subscribed`, by the actor on the verdict date, and the subscription
// evolve made is appended, refused where another write subscribed them
// since the load.
export function subscribing(input: Subscribe, open: Open): Write<Subscribed> {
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
      const holdings = open(tx)
      const m = await holdings.loadSubscribe(input.member)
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
      const { theirs, by } = await holdings.load(input.member)
      const payload = { member: input.member, account, shares: m.shares, entry, currency: m.currency, amount: cents, posting: logged(posting) }
      const e = event({ n: 0, op, actor: by.actor, date: by.today, payload, v: versions }, m.currency)!
      const next = evolve(theirs, e).subscriptions.get(input.member)!
      if (!(await holdings.appendSubscription(next))) {
        throw refusal('the member subscribed since it was read')
      }
      return { member: input.member, account, shares: m.shares, currency: m.currency, amount: cents, entry }
    },
    payload: (v) => ({
      ...v,
      motion: input.motion,
      ...(posting ? { posting: logged(posting), label: personal('account.account.label', v.member, label), parent } : {}),
    }),
  }
}

// Members admitted subscribe their shares; a call subscribed whole or
// not, as the account feat's label declares.
export async function subscribe(items: readonly Subscribe[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Subscribed>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => subscribing(i, open)))
}

// What follows an admission, whichever write admits: the member's
// subscription, an effect in the admission's transaction citing it, and
// one the admission requires, so a subscription refused forgoes the
// admission with it. Where the terms or the month refuse the shares on
// the verdict date, the subscription writes nothing and its guard refuses
// it, saying why. An effect writes a call of one.
export async function subscribed(request: unknown, deps: Deps, open: Open): Promise<Done[]> {
  const { member, motion } = request as { member: string; motion: string }
  return [done(op, await single(subscribe, open)({ member, motion }, deps))]
}
