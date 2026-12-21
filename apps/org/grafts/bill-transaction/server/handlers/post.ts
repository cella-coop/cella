import { atomic, call, refusal, whole, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { approving, paying } from '@cella/org-bill/api'
import { actions, type Act, type Acted } from '@cella/org-bill/models'
import { day, decide, words } from '@cella/org-models'
import { logged, record } from '@cella/org-transaction/api'
import type { Entry } from '@cella/org-transaction/models'
import { event, evolve, versions, type Posts } from '../../shared/models/evolve.ts'
import { rules } from '../../shared/models/rules.ts'
import type { Books, Open } from '../ports/index.ts'

type Op = 'bill:bill:approve' | 'bill:bill:pay'

// Posts what a bill event puts in the books, once the bill feat has
// moved it: the event's lines, `bill_transaction.lines`, and the bill's
// postings loaded, an event it posted already refused there; the entry
// recorded through the transaction feat's published write, in the bill's
// currency; the command read as its domain event, `charged` or `settled`,
// by the actor on the verdict date, and evolved on the postings loaded;
// judged by bill-transaction's rules over the link evolve made, in the
// rule's words; and appended only where no other write linked the event
// since the load. The guards, `bill_transaction.charged` and `paid`,
// judge it again as the notary settles it, the authority, and alone
// check that the entry's lines are the event's. One of no amount posts
// nothing; a move of no bill the feat refuses before anything is posted.
async function posted(tx: Db, books: Books, op: Op, v: Acted, posts: Posts): Promise<{ entry: string; posting: Entry } | null> {
  if (!v.amount) {
    return null
  }
  const { lines: rows, linked, by } = await books.load(v.bill, posts)
  for (const l of linked.values()) {
    if (l.event === posts) {
      throw refusal(`${v.bill}'s ${posts} is posted already, by ${l.entry}`)
    }
  }
  const lines = rows.map((r) => ({ account: r.account, side: r.side, cents: whole(r.cents) }))
  const label = posts === 'charge' ? `Bill ${v.bill}` : `Payment of ${v.bill}`
  const posting = { date: v.day, label, lines, currency: v.currency }
  const { entry } = await record(tx, posting)
  const e = event({ n: 0, op, actor: by.actor, date: by.today, payload: { bill: v.bill, entry, posting: logged(posting) }, v: versions })!
  const next = evolve(linked, e).get(entry)!
  const state = { named: v.bill, bill: v.bill, claimed: entry, entry: next.entry, dated: day(posting.date), day: day(v.day) }
  const refused = decide(rules, op, state)
  if (refused) {
    const { reason, fix } = words(refused, state)
    throw refusal(reason, fix)
  }
  if (!(await books.append(next))) {
    throw refusal(`${v.bill}'s ${posts} was posted since it was read`)
  }
  return { entry, posting }
}

// A bill write with its posting, the entry in the payload with its date,
// label and lines as the journal shows them (`logged`), so its fold posts
// it again: one item's write. The bill is loaded as its reader by the
// feat's own load.
export function posting<L>(w: Write<Acted, L>, posts: Posts, open: Open): Write<Acted & { entry: string | null }, L> {
  let kept: Entry | null = null
  return {
    op: w.op,
    request: w.request,
    load: w.load,
    state: async (tx, proof, loaded) => {
      const value = await w.state(tx, proof, loaded)
      const made = await posted(tx, open(tx), w.op as Op, value, posts)
      kept = made?.posting ?? null
      return { ...value, entry: made?.entry ?? null }
    },
    payload: (v) => ({ ...w.payload(v), entry: v.entry, ...(kept ? { posting: logged(kept) } : {}) }),
  }
}

// Approves bills and charges each: its category and deductible VAT
// debited, what is owed the supplier (401) credited. The approver's limit
// caps each total; a call is approved whole or not, as the bill feat's
// label declares.
export async function approve(items: readonly Act[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Acted & { entry: string | null }>> {
  return call(deps, 'bill:bill:approve', atomic(actions['bill:bill:approve'], o.atomic), items.map((i) => posting(approving(i), 'charge', open)))
}

// Pays approved bills: what is owed each supplier settled from the bank,
// under pay-supplier and its limit; a call paid whole or not.
export async function pay(items: readonly Act[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Acted & { entry: string | null }>> {
  return call(deps, 'bill:bill:pay', atomic(actions['bill:bill:pay'], o.atomic), items.map((i) => posting(paying(i), 'payment', open)))
}
