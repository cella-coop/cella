// The feat's public writes, POST /api/account/<op> once the server exists,
// the write spec a graft composes, its reads, and its slice, which the
// shell mounts.
import { action, type Slice } from '@cella/org-db'
import { close, nextPeriod, open } from '../handlers/index.ts'
import { account, accounts, chart, period, periods } from '../drivers/account.ts'
import { term, terms } from '../drivers/terms.ts'
import { contract } from './contract.ts'
import { bodyActionsAccount, bodyMountAccount, withBodyAccount } from './body-account.ts'
import { bodyActionsPeriod, bodyMountPeriod, withBodyPeriod } from './body-period.ts'
import { bodyActionsTerms, bodyMountTerms, withBodyTerms } from './body-terms.ts'

export { adopt, close, freeze, freezeOwn, freezing, holding, nextPeriod, open, opening } from '../handlers/index.ts'
export { account, accounts, period, periods } from '../drivers/account.ts'
export { term, terms } from '../drivers/terms.ts'
export { report, reports } from '../drivers/report.ts'
export { saveBodyAccount } from '../handlers/body-account.ts'
export { saveBodyPeriod } from '../handlers/body-period.ts'
export { saveBodyTerms } from '../handlers/body-terms.ts'

// The chart, the periods and the statutes' capital clauses; opening the
// next period, and
// closing one, which `account.closes` decides and after which nothing
// posts into it. Capital clauses are copied from the rule a motion adopts,
// by `adopt`, which account-motion carries.
export const slice: Slice = {
  name: 'account',
  // Its public ops, which other slices guard on, run or react to, and
  // whose requests only expand (tools/public.mjs).
  public: [
    'account:account:draw',
    'account:account:freeze',
    'account:capital:pay',
    'account:capital:repay',
    'account:capital:spread',
    'account:capital:subscribe',
    'account:capital:withdraw',
    'account:own:freeze',
    'account:own:withdraw',
    'account:terms:adopt',
  ],
  queries: contract,
  collections: {
    accounts: {
      list: chart,
      item: withBodyAccount(account),
      index: async (db) => (await accounts(db)).map((a) => ({ id: a.id, title: `${a.code} ${a.label}`, sub: a.kind })),
      body: bodyMountAccount,
      actions: {
        ...bodyActionsAccount,
      },
    },
    periods: {
      list: periods,
      item: withBodyPeriod(period),
      // The month the books open next.
      about: async (db) => nextPeriod(db),
      body: bodyMountPeriod,
      actions: {
        ...bodyActionsPeriod,
        open: action('account:period:open', (form) => ({ month: form.get('month') }), open),
        close: action('account:period:close', (_, id) => ({ month: id ?? '' }), close),
      },
    },
    terms: {
      list: terms,
      item: withBodyTerms(term),
      body: bodyMountTerms,
      actions: {
        ...bodyActionsTerms,
      },
    },
  },
}
