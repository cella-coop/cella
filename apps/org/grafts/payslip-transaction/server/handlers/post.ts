import { atomic, call, refusal, whole, personal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { approving, paying } from '@cella/org-payslip/api'
import { actions, type Ran, type Run } from '@cella/org-payslip/models'
import { day, decide, words } from '@cella/org-models'
import { logged, record } from '@cella/org-transaction/api'
import type { Entry } from '@cella/org-transaction/models'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import { rules } from '../../shared/models/rules.ts'
import type { Books, Open } from '../ports/index.ts'

type Posts = 'accrual' | 'payment'

const ops: Readonly<Record<Posts, keyof typeof actions>> = { accrual: 'payslip:run:approve', payment: 'payslip:run:pay' }

// A personal figure a graft above kept of a payment's lines, by its
// personal column and its subject.
type Kept = { field: string; subject: string; cents: number }

// Posts what a run's event puts in the books, once the payslip feat has
// moved the run: the event's lines, `payslip_transaction.lines`, and the
// run's postings loaded, an event it posted already refused there, and on
// a payment the lines the grafts above registered beside them,
// `payslip_transaction.added`, each naming whose figure it is where it is
// a person's; the entry recorded through the transaction feat's published
// write, in the run's currency; the command read as its domain event,
// `accrued` or `disbursed`, by the actor on the verdict date, and evolved
// on the postings loaded; judged by payslip-transaction's rules over the
// link evolve made, in the rule's words; and appended only where no other
// write linked the event since the load, after which each graft above
// keeps what it added, `payslip_transaction.keep`, answering the personal
// figures it kept. The guards, `payslip_transaction.accrued` and `paid`,
// judge it again as the notary settles it, the authority, and alone check
// that the entry's lines are the event's.
// The accrual is dated the run's last day, so it lands in the month the
// pay is for; the payment the day it was paid. A run the write did not
// move posts nothing, and the feat's guard refuses it.
async function posted(tx: Db, books: Books, v: Ran, posts: Posts): Promise<{ entry: string; posting: Entry; kept: Kept[] } | null> {
  if (!v.day) {
    return null
  }
  const { lines: rows, linked, by } = await books.load(v.month, posts)
  for (const l of linked.values()) {
    if (l.event === posts) {
      throw refusal(`${v.month}'s ${posts} is posted already, by ${l.entry}`)
    }
  }
  const added = posts === 'payment' ? await books.added(v.month) : []
  const lines = [
    ...rows.map((r) => ({ account: r.account, side: r.side, cents: whole(r.cents) })),
    ...added.map((r) => ({ account: r.account, side: r.side, cents: whole(r.cents), ...(r.person ? { person: r.person } : {}) })),
  ]
  const date = posts === 'accrual' ? (rows[0]?.day ?? v.day) : v.day
  const label = posts === 'accrual' ? `Payroll, ${v.month}` : `Payroll paid, ${v.month}`
  const posting = { date, label, lines, currency: v.currency }
  const { entry } = await record(tx, posting)
  const e = event({ n: 0, op: ops[posts], actor: by.actor, date: by.today, payload: { month: v.month, entry, posting: logged(posting) }, v: versions })!
  const next = evolve(linked, e).get(entry)!
  const judged = { month: v.month, event: posts, run: v.month, claimed: entry, entry: next.entry, dated: day(posting.date), due: day(date) }
  const refused = decide(rules, ops[posts], judged)
  if (refused) {
    const { reason, fix } = words(refused, judged)
    throw refusal(reason, fix)
  }
  if (!(await books.append(next))) {
    throw refusal(`${v.month}'s ${posts} was posted since it was read`)
  }
  const kept =
    posts === 'payment'
      ? (await books.keep(v.month, entry)).map((k) => ({ field: k.field, subject: k.subject, cents: whole(k.cents) }))
      : []
  return { entry, posting, kept }
}

// The payslip feat's move, loaded as its reader by the feat's own load,
// then posted.
export function posting<L>(w: Write<Ran, L>, posts: Posts, open: Open): Write<Ran & { entry: string | null }, L> {
  // The entry it posts and the personal figures the grafts above kept of
  // it, which its payload keeps for their folds, each as its commitment.
  let made: { posting: Entry; kept: Kept[] } | null = null
  return {
    op: w.op,
    request: w.request,
    load: w.load,
    state: async (tx, proof, loaded) => {
      const value = await w.state(tx, proof, loaded)
      const done = await posted(tx, open(tx), value, posts)
      made = done
      return { ...value, entry: done?.entry ?? null }
    },
    payload: (v) => ({
      ...w.payload(v),
      entry: v.entry,
      ...(made
        ? {
            posting: logged(made.posting),
            ...(made.kept.length ? { kept: made.kept.map((k) => ({ field: k.field, subject: k.subject, cents: personal(k.field, k.subject, k.cents) })) } : {}),
          }
        : {}),
    }),
  }
}

// Approves runs and accrues each: gross pay and the employer's
// contributions charged, net pay owed the members and contributions owed
// the social funds; a call is approved whole or not, as the payslip
// feat's label declares.
export async function approve(items: readonly Run[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Ran & { entry: string | null }>> {
  return call(deps, ops.accrual, atomic(actions[ops.accrual], o.atomic), items.map((i) => posting(approving(i, deps.actor), 'accrual', open)))
}

// Pays approved runs from the bank: what the members and the social
// funds are owed, settled; a call paid whole or not.
export async function pay(items: readonly Run[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Ran & { entry: string | null }>> {
  return call(deps, ops.payment, atomic(actions[ops.payment], o.atomic), items.map((i) => posting(paying(i), 'payment', open)))
}
