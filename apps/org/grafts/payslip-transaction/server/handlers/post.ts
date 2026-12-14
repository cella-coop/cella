import type { Refused, Settled } from '@cella/org-actions'
import { whole, personal, write, type Db, type Deps, type Write } from '@cella/org-db'
import { approving, paying } from '@cella/org-payslip/api'
import type { Ran, Run } from '@cella/org-payslip/models'
import { logged, record } from '@cella/org-transaction/api'
import type { Entry } from '@cella/org-transaction/models'
import type { Books, Open } from '../ports/index.ts'

type Event = 'accrual' | 'payment'

// A personal figure a graft above kept of a payment's lines, by its
// personal column and its subject.
type Kept = { field: string; subject: string; cents: number }

// Posts what a run's event puts in the books: the lines are
// `payslip_transaction.lines`, asked of the Books port, and on a payment
// those the grafts above registered beside them, `payslip_transaction.added`,
// each naming whose figure it is where it is a person's;
// recorded through the transaction feat in the run's currency and linked
// in `posting`, after
// which each graft above keeps what it added, `payslip_transaction.keep`,
// answering the personal figures it kept.
// The accrual is dated the run's last day, so it lands in the month the
// pay is for; the payment the day it was paid. A run the write did not
// move posts nothing, and the feat's guard refuses it.
async function posted(tx: Db, books: Books, v: Ran, event: Event): Promise<{ entry: string; posting: Entry; kept: Kept[] } | null> {
  if (!v.day) {
    return null
  }
  const rows = await books.lines(v.month, event)
  const added = event === 'payment' ? await books.added(v.month) : []
  const lines = [
    ...rows.map((r) => ({ account: r.account, side: r.side, cents: whole(r.cents) })),
    ...added.map((r) => ({ account: r.account, side: r.side, cents: whole(r.cents), ...(r.person ? { person: r.person } : {}) })),
  ]
  const date = event === 'accrual' ? (rows[0]?.day ?? v.day) : v.day
  const label = event === 'accrual' ? `Payroll, ${v.month}` : `Payroll paid, ${v.month}`
  const posting = { date, label, lines, currency: v.currency }
  const { entry } = await record(tx, posting)
  await books.link(entry, v.month, event)
  const kept =
    event === 'payment'
      ? (await books.keep(v.month, entry)).map((k) => ({ field: k.field, subject: k.subject, cents: whole(k.cents) }))
      : []
  return { entry, posting, kept }
}

function posting(w: Write<Ran>, event: Event, open: Open): Write<Ran & { entry: string | null }> {
  // The entry it posts and the personal figures the grafts above kept of
  // it, which its payload keeps for their folds, each as its commitment.
  let made: { posting: Entry; kept: Kept[] } | null = null
  return {
    op: w.op,
    request: w.request,
    state: async (tx, proof) => {
      const value = await w.state(tx, proof)
      const done = await posted(tx, open(tx), value, event)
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

// Approves a run and accrues it: gross pay and the employer's
// contributions charged, net pay owed the members and contributions owed
// the social funds.
export async function approve(input: Run, deps: Deps, open: Open): Promise<Settled<Ran & { entry: string | null }> | Refused> {
  return write(deps, posting(approving(input, deps.actor), 'accrual', open))
}

// Pays an approved run from the bank: what the members and the social
// funds are owed, settled.
export async function pay(input: Run, deps: Deps, open: Open): Promise<Settled<Ran & { entry: string | null }> | Refused> {
  return write(deps, posting(paying(input), 'payment', open))
}
