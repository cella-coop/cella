import type { Refused, Settled } from '@cella/org-actions'
import { whole, done, write, type Deps, type Done } from '@cella/org-db'
import { distributing } from '@cella/org-returns/api'
import type { Distribute, Distributed } from '@cella/org-returns/models'
import { logged, record } from '@cella/org-transaction/api'
import type { Entry, Line } from '@cella/org-transaction/models'

// Distributes an approved split and posts it in one write: the returns
// feat's state, then the entry whose lines `returns_transaction.lines`
// gives, linked in `distribution`. It cites the motion that approved the
// split. The guards decide: that the split was approved
// (`returns.distributes`), by that motion (motion-returns's), and
// that the entry posts exactly the split (`posted`).
export async function distribute(input: Distribute, deps: Deps): Promise<Settled<Distributed & { entry: string }> | Refused> {
  const w = distributing(input)
  // The entry it posts, which its payload keeps for its fold.
  let posting: Entry | null = null
  return write(deps, {
    op: w.op,
    request: w.request,
    state: async (tx, proof) => {
      const value = await w.state(tx, proof)
      // No such distribution: nothing to post, and `returns.distributes`
      // refuses.
      if (!value.distributed) {
        return { ...value, entry: '' }
      }
      const { rows } = await tx.query<{ account: string; side: Line['side']; cents: string }>(
        'SELECT account, side, cents FROM returns_transaction.lines($1)',
        [input.distribution],
      )
      const lines = rows.map((r) => ({ account: r.account, side: r.side, cents: whole(r.cents) }))
      posting = { date: value.distributed, label: `Distribution of the ${value.year} surplus`, lines, currency: value.currency }
      const { entry } = await record(tx, posting)
      await tx.query('INSERT INTO returns_transaction.distribution (distribution, entry) VALUES ($1, $2)', [input.distribution, entry])
      return { ...value, entry }
    },
    payload: (v) => ({ ...w.payload(v), entry: v.entry, ...(posting ? { posting: logged(posting) } : {}) }),
  })
}

// What follows an approval: the split distributed and posted, a write of
// its own signed by whoever signed the approval and citing its motion,
// with the request the reactions to a distribution read, so the credits
// of shares follow it.
export async function distributed(request: unknown, deps: Deps): Promise<Done[]> {
  const { distribution, motion } = request as Distribute
  const input = { distribution, motion }
  return [done('returns:distribution:distribute', await distribute(input, deps))]
}
