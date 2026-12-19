// The feat's public writes, POST /api/account/<op> once the server exists,
// the write spec a graft composes, its reads, and its slice, which the
// shell mounts.
import { plural, type FormFields, type Slice } from '@cella/org-db'
import { closePeriod, openPeriod } from './writes.ts'
import { account, accounts, chart, nextPeriod, period, periods } from '../drivers/pg/account.ts'
import { term, terms } from '../drivers/pg/terms.ts'
import { contract } from './contract.ts'
import { queries } from './queries.ts'
import { bodyActionsAccount, bodyMountAccount, withBodyAccount } from './body-account.ts'
import { bodyActionsPeriod, bodyMountPeriod, withBodyPeriod } from './body-period.ts'
import { bodyActionsTerms, bodyMountTerms, withBodyTerms } from './body-terms.ts'

export { adoptTerms, closePeriod, freeze, freezeOwn, freezing, holding, opening, openPeriod, saveBodyAccount, saveBodyPeriod, saveBodyTerms } from './writes.ts'
export { account, accounts, nextPeriod, period, periods } from '../drivers/pg/account.ts'
export { term, terms } from '../drivers/pg/terms.ts'
export { report, reports } from '../drivers/pg/report.ts'
export { against } from '../drivers/pg/replay.ts'

// Opening a period posts its month, `YYYY-MM`; closing one reads no
// field, its record the period.
const opened = { month: { kind: 'text', required: true } } as const satisfies FormFields
const recorded = {} as const satisfies FormFields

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
  queries: { ...contract, ...queries },
  collections: {
    accounts: {
      list: chart,
      item: withBodyAccount(async (db, id) => (await account(db, [id]))[0] ?? null),
      index: async (db) => (await accounts(db)).map((a) => ({ id: a.id, title: `${a.code} ${a.label}`, sub: a.kind })),
      body: bodyMountAccount,
      actions: {
        ...bodyActionsAccount,
      },
    },
    periods: {
      list: periods,
      item: withBodyPeriod(async (db, id) => (await period(db, [id]))[0] ?? null),
      // The month the books open next.
      about: async (db) => nextPeriod(db),
      body: bodyMountPeriod,
      actions: {
        ...bodyActionsPeriod,
        open: plural('account:period:open', (form) => ({ month: form.get('month') }), openPeriod, opened),
        close: plural('account:period:close', (_, id) => ({ month: id ?? '' }), closePeriod, recorded),
      },
    },
    terms: {
      list: terms,
      item: withBodyTerms(async (db, id) => (await term(db, [id]))[0] ?? null),
      body: bodyMountTerms,
      actions: {
        ...bodyActionsTerms,
      },
    },
  },
}
