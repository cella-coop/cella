// The graft's writes, reads and slice, which the shell mounts: the trial
// balance on the chart and whether the whole of it agrees, an account's
// ledger and a period's entries on their pages, and a company's books
// imported from its last tool's FEC.
import type { Slice } from '@cella/org-db'
import { agrees, balances, categories, entries, ledger } from '../drivers/pg/balance.ts'
import { fec } from './imports.ts'
import { contract } from './contract.ts'

export { agrees, balances, entries, ledger } from '../drivers/pg/balance.ts'
export { carryEntry } from './writes.ts'
export { against } from '../drivers/pg/replay.ts'

export const slice: Slice = {
  name: 'account-transaction',
  queries: contract,
  imports: { fec },
  extends: {
    accounts: { list: balances, item: async (db, code) => (await ledger(db, [code]))[0], about: agrees },
    periods: { item: async (db, month) => (await entries(db, [month]))[0] },
    transactions: { list: categories },
  },
}
