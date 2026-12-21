import { atomic, call, refusal, whole, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { approving, reimbursing } from '@cella/org-expense/api'
import { actions, type Act, type Acted } from '@cella/org-expense/models'
import { day, decide, words } from '@cella/org-models'
import { logged, record } from '@cella/org-transaction/api'
import type { Entry } from '@cella/org-transaction/models'
import { event, evolve, versions, type Posts } from '../../shared/models/evolve.ts'
import { rules } from '../../shared/models/rules.ts'
import type { Books, Open } from '../ports/index.ts'

type Op = 'expense:expense:approve' | 'expense:expense:reimburse'

// Posts what an expense event puts in the books, once the expense feat
// has moved it: the event's lines, `expense_transaction.lines`, the
// expense's currency and its postings loaded, an event it posted already
// refused there; the entry recorded through the transaction feat's
// published write, in the expense's currency; the command read as its
// domain event, `charged` or `paid`, by the actor on the verdict date,
// and evolved on the postings loaded; judged by expense-transaction's
// rules over the link evolve made, in the rule's words; and appended
// only where no other write linked the event since the load. The guards,
// `expense_transaction.charged` and `paid`, judge it again as the notary
// settles it, the authority, and alone check that the entry's lines are
// the event's. One of no amount posts nothing.
async function posted(tx: Db, books: Books, op: Op, v: Acted, posts: Posts): Promise<{ entry: string; posting: Entry } | null> {
  if (!v.amount) {
    return null
  }
  const { lines: rows, currency, linked, by } = await books.load(v.expense, posts)
  for (const l of linked.values()) {
    if (l.event === posts) {
      throw refusal(`${v.expense}'s ${posts} is posted already, by ${l.entry}`)
    }
  }
  const lines = rows.map((r) => ({ account: r.account, side: r.side, cents: whole(r.cents) }))
  const label = posts === 'charge' ? `Expense ${v.expense}` : `Reimbursement of ${v.expense}`
  const posting = { date: v.day, label, lines, currency }
  const { entry } = await record(tx, posting)
  const e = event({ n: 0, op, actor: by.actor, date: by.today, payload: { expense: v.expense, entry, posting: logged(posting) }, v: versions })!
  const next = evolve(linked, e).get(entry)!
  const judged = { named: v.expense, event: posts, expense: v.expense, claimed: entry, entry: next.entry, dated: day(posting.date), day: day(v.day) }
  const refused = decide(rules, op, judged)
  if (refused) {
    const { reason, fix } = words(refused, judged)
    throw refusal(reason, fix)
  }
  if (!(await books.append(next))) {
    throw refusal(`${v.expense}'s ${posts} was posted since it was read`)
  }
  return { entry, posting }
}

// The expense feat's move, loaded as its reader by the feat's own load,
// then posted.
export function posting<L>(w: Write<Acted, L>, posts: Posts, open: Open): Write<Acted & { entry: string | null }, L> {
  // The entry it posts, which its payload keeps for its fold.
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

// Approves expenses and charges each: its category and deductible VAT
// debited, what is owed the member (421) credited. The approver's limit
// and budget cap each amount; a call is approved whole or not, as the
// expense feat's label declares.
export async function approve(items: readonly Act[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Acted & { entry: string | null }>> {
  return call(deps, 'expense:expense:approve', atomic(actions['expense:expense:approve'], o.atomic), items.map((i) => posting(approving(i), 'charge', open)))
}

// Reimburses approved expenses: what is owed each member settled from
// the bank, under reimburse-expense and its limit; a call paid whole or
// not.
export async function reimburse(items: readonly Act[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Acted & { entry: string | null }>> {
  return call(deps, 'expense:expense:reimburse', atomic(actions['expense:expense:reimburse'], o.atomic), items.map((i) => posting(reimbursing(i), 'payment', open)))
}
