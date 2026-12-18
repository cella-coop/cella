import { atomic, call, refusal, single, whole, done, type Called, type Deps, type Done, type Write } from '@cella/org-db'
import { distributing as spec } from '@cella/org-returns/api'
import { actions, type Distribute, type Distributed } from '@cella/org-returns/models'
import { day, decide, words } from '@cella/org-models'
import { logged, record } from '@cella/org-transaction/api'
import type { Entry } from '@cella/org-transaction/models'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import { rules } from '../../shared/models/rules.ts'
import type { Open } from '../ports/index.ts'

const op = 'returns:distribution:distribute' satisfies keyof typeof actions

// Distributes an approved split and posts it in one write: the returns
// feat's state, then the posting, which loads, decides, evolves and
// appends: the split's lines, `returns_transaction.lines`, and the
// distribution's entry loaded, one posted already refused there; the
// entry recorded through the transaction feat's published write; the
// command read as its domain event, `booked`, by the actor on the verdict
// date, and evolved on what was loaded; judged by returns-transaction's
// rules over the link evolve made, in the rule's words; and appended only
// where no other write linked the distribution since the load. It cites
// the motion that approved the split. The guards decide again, the
// authority: that the split was approved (`returns.distributes`), by that
// motion (motion-returns's), and that the entry posts exactly the split
// (`posted`), which they alone check. One item's write.
export function distributing(input: Distribute, open: Open) {
  return posting(spec(input), input, open)
}

// Returns' spec, loaded as its reader by its own load, then posted.
function posting<L>(w: Write<Distributed, L>, input: Distribute, open: Open): Write<Distributed & { entry: string }, L> {
  // The entry it posts, which its payload keeps for its fold.
  let posting: Entry | null = null
  return {
    op: w.op,
    request: w.request,
    load: w.load,
    state: async (tx, proof, loaded) => {
      // Returns' spec, loaded as its reader by its own load, refuses no
      // such distribution, one not approved and one distributed already,
      // before anything is posted.
      const value = await w.state(tx, proof, loaded)
      const books = open(tx)
      const { lines: rows, linked, by } = await books.load(input.distribution)
      const was = linked.get(input.distribution)
      if (was) {
        throw refusal(`${input.distribution} is posted already, by ${was.entry}`)
      }
      const lines = rows.map((r) => ({ account: r.account, side: r.side, cents: whole(r.cents) }))
      posting = { date: value.distributed, label: `Distribution of the ${value.year} surplus`, lines, currency: value.currency }
      const { entry } = await record(tx, posting)
      const e = event({ n: 0, op, actor: by.actor, date: by.today, payload: { distribution: input.distribution, entry, posting: logged(posting) }, v: versions })!
      const next = evolve(linked, e).get(input.distribution)!
      const judged = { named: input.distribution, entry: next.entry, dated: day(posting.date), distributed: day(value.distributed) }
      const refused = decide(rules, op, judged)
      if (refused) {
        const { reason, fix } = words(refused, judged)
        throw refusal(reason, fix)
      }
      if (!(await books.append(next))) {
        throw refusal(`${input.distribution} was posted since it was read`)
      }
      return { ...value, entry }
    },
    payload: (v) => ({ ...w.payload(v), entry: v.entry, ...(posting ? { posting: logged(posting) } : {}) }),
  }
}

// Distributes approved splits and posts each; a call distributed whole
// or not, as the returns feat's label declares.
export async function distribute(items: readonly Distribute[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Distributed & { entry: string }>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => distributing(i, open)))
}

// What follows an approval: the split distributed and posted, a write of
// its own signed by whoever signed the approval and citing its motion,
// with the request the reactions to a distribution read, so the credits
// of shares follow it: a call of one, as an effect writes.
export async function distributed(request: unknown, deps: Deps, open: Open): Promise<Done[]> {
  const { distribution, motion } = request as Distribute
  const input = { distribution, motion }
  return [done(op, await single(distribute, open)(input, deps))]
}
