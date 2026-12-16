import { atomic, call, type Called, type Deps, type Write } from '@cella/org-db'
import { opening } from '@cella/org-account/api'
import { logged, record } from '@cella/org-transaction/api'
import type { Posted } from '@cella/org-transaction/models'
import { actions, type Carryover } from '../../shared/models/actions.ts'
import type { Open } from '../ports/index.ts'

const op = 'account-transaction:entry:carry' satisfies keyof typeof actions

// One entry carried over from the coop's last tool: the accounts it
// names that the chart lacks, opened of the kind their class makes them,
// then the entry, recorded in the journal. The log commits to the entry
// as the journal keeps it, as a post does, and names the accounts it
// asked to open, with their labels, and those it opened;
// `account_transaction.carries` checks both. It names the entry's
// circle, which the guards read.
export const carrying = (input: Carryover, open: Open): Write<Posted & { opened: string[]; circle?: string }> => {
  const { accounts, ...entry } = input
  return {
    op,
    request: { ...entry, accounts },
    state: async (tx) => {
      const opened = await opening(tx, accounts)
      const posted = await record(tx, entry)
      const circle = await open(tx).circle(posted.entry)
      return { ...posted, opened, ...(circle === undefined ? {} : { circle }) }
    },
    payload: (v) => ({ entry: v.entry, ...logged(entry), accounts, opened: v.opened, ...(v.circle === undefined ? {} : { circle: v.circle }) }),
  }
}

// Carries entries over, each item alone, as its label declares: a
// company's books carry each entry they can, and say why of each other.
export async function carry(items: readonly Carryover[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Posted & { opened: string[]; circle?: string }>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => carrying(i, open)))
}
