import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { opening } from '@cella/org-account/api'
import { day, decide, words } from '@cella/org-models'
import { logged, record } from '@cella/org-transaction/api'
import type { Posted } from '@cella/org-transaction/models'
import { actions, type Carryover } from '../../shared/models/commands.ts'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import { rules } from '../../shared/models/rules.ts'
import type { Open } from '../ports/index.ts'

const op = 'account-transaction:entry:carry' satisfies keyof typeof actions

// One entry carried over from the coop's last tool, in one write: the
// accounts it names that the chart lacks, opened of the kind their class
// makes them, then the entry, recorded in the journal, each by its
// feat's published write. Then it loads the circle and the date the
// journal holds the entry on, with who writes and the verdict date;
// reads the command as its domain event, `carried`, and evolves the
// carry by it; and judges what evolve made by account-transaction's
// rules against the entry loaded, in the rule's words, filled with the
// values read, as its guard says them. It appends
// nothing, the graft holding no table. The log commits to the entry as
// the journal keeps it, as a post does, and names the accounts it asked
// to open, with their labels, and those it opened;
// `account_transaction.carries`, the authority, judges both again as
// the notary settles it. It names the entry's circle, which the guards
// read.
export const carrying = (input: Carryover, open: Open): Write<Posted & { opened: string[]; circle?: string }> => {
  const { accounts, ...entry } = input
  return {
    op,
    request: { ...entry, accounts },
    state: async (tx) => {
      const opened = await opening(tx, accounts)
      const posted = await record(tx, entry)
      const { circle, date, by } = await open(tx).load(posted.entry)
      const e = event({ n: 0, op, actor: by.actor, date: by.today, payload: { entry: posted.entry, date: entry.date, opened }, v: versions })!
      const made = evolve(new Map(), e).get(posted.entry)!
      const judged = { named: posted.entry, entry: date === null ? null : made.entry, dated: date === null ? null : day(date), date: day(made.date), unopened: null }
      const refused = decide(rules, op, judged)
      if (refused) {
        const { reason, fix } = words(refused, judged)
        throw refusal(reason, fix)
      }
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
