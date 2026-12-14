import type { Refused, Settled } from '@cella/org-actions'
import { whole, write, type Db, type Deps, type Write } from '@cella/org-db'
import { approving, paying } from '@cella/org-bill/api'
import type { Act, Acted } from '@cella/org-bill/models'
import { logged, record } from '@cella/org-transaction/api'
import type { Entry } from '@cella/org-transaction/models'
import type { Books, Open } from '../ports/index.ts'

type Event = 'charge' | 'payment'

// Posts what a bill event puts in the books: the lines are
// `bill_transaction.lines`, asked of the Books port, recorded through the
// transaction feat in the bill's currency and linked in `posting`. One of
// no amount posts nothing; a move of no bill the feat refuses before
// anything is posted.
async function posted(tx: Db, books: Books, v: Acted, event: Event): Promise<{ entry: string; posting: Entry } | null> {
  if (!v.amount) {
    return null
  }
  const rows = await books.lines(v.bill, event)
  const lines = rows.map((r) => ({ account: r.account, side: r.side, cents: whole(r.cents) }))
  const label = event === 'charge' ? `Bill ${v.bill}` : `Payment of ${v.bill}`
  const posting = { date: v.day, label, lines, currency: v.currency }
  const { entry } = await record(tx, posting)
  await books.link(entry, v.bill, event)
  return { entry, posting }
}

// A bill write with its posting, the entry in the payload with its date,
// label and lines as the journal shows them (`logged`), so its fold posts
// it again.
function posting(w: Write<Acted>, event: Event, open: Open): Write<Acted & { entry: string | null }> {
  let kept: Entry | null = null
  return {
    op: w.op,
    request: w.request,
    state: async (tx, proof) => {
      const value = await w.state(tx, proof)
      const made = await posted(tx, open(tx), value, event)
      kept = made?.posting ?? null
      return { ...value, entry: made?.entry ?? null }
    },
    payload: (v) => ({ ...w.payload(v), entry: v.entry, ...(kept ? { posting: logged(kept) } : {}) }),
  }
}

// Approves a bill and charges it: its category and deductible VAT
// debited, what is owed the supplier (401) credited. The approver's limit
// caps its total.
export async function approve(input: Act, deps: Deps, open: Open): Promise<Settled<Acted & { entry: string | null }> | Refused> {
  return write(deps, posting(approving(input), 'charge', open))
}

// Pays an approved bill: what is owed the supplier settled from the bank,
// under pay-supplier and its limit.
export async function pay(input: Act, deps: Deps, open: Open): Promise<Settled<Acted & { entry: string | null }> | Refused> {
  return write(deps, posting(paying(input), 'payment', open))
}
