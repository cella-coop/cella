import type { Refused, Settled } from '@cella/org-actions'
import { refusal, whole, write, type Db, type Deps, type Write } from '@cella/org-db'
import { issuing, paying, voiding } from '@cella/org-invoice/api'
import type { Issue, Issued, Paid, Payment, Void, Voided } from '@cella/org-invoice/models'
import { logged, record } from '@cella/org-transaction/api'
import type { Entry } from '@cella/org-transaction/models'
import { event, evolve, versions, type Posts } from '../../shared/models/evolve.ts'
import type { Books, Open } from '../ports/index.ts'

const ops: Readonly<Record<Posts, string>> = { issue: 'invoice:invoice:issue', payment: 'invoice:invoice:payment', void: 'invoice:invoice:void' }

// Posts what an invoice event puts in the books, once the invoice feat
// has moved it: the event's lines, `invoice_transaction.lines` or
// `.payment_lines`, the invoice's currency and its postings loaded, an
// event it posted already refused there; the entry recorded through the
// transaction feat's published write, in the invoice's currency; the
// command read as its domain event, `billed`, `received` or `credited`, by the
// actor on the verdict date, and evolved on the postings loaded; and
// appended only where no other write linked the event since the load.
// Invoice-transaction declares no rule: its guards,
// `invoice_transaction.issued` and `voided`, judge it as the notary
// settles it, the authority, and alone check that the entry's lines are
// the event's.
async function posted(tx: Db, books: Books, invoice: string, posts: Posts, date: string, label: string, payment?: number) {
  const { lines: rows, currency, linked, by } = await books.load(invoice, posts, payment ?? null)
  for (const l of linked.values()) {
    if (posts === 'payment' ? l.payment === payment : l.event === posts) {
      throw refusal(`${invoice}'s ${posts}${posts === 'payment' ? ` ${payment}` : ''} is posted already, by ${l.entry}`)
    }
  }
  const lines = rows.map((r) => ({ account: r.account, side: r.side, cents: whole(r.cents) }))
  const posting = { date, label, lines, currency }
  const { entry } = await record(tx, posting)
  const e = event({ n: 0, op: ops[posts], actor: by.actor, date: by.today, payload: { invoice, entry, payment, posting: logged(posting) }, v: versions })!
  const next = evolve(linked, e).get(entry)!
  if (!(await books.append(next))) {
    throw refusal(`${invoice}'s ${posts} was posted since it was read`)
  }
  return { entry, posting }
}

// An invoice write with its posting, in one transaction under one verdict:
// the invoice feat's state, then the entry, and the entry in the payload,
// with its date, label and lines as the journal shows them (`logged`), so
// its fold posts it again.
function posting<T>(w: Write<T>, post: (tx: Db, value: T) => Promise<{ entry: string; posting: Entry } | null>): Write<T & { entry: string | null }> {
  let kept: Entry | null = null
  return {
    op: w.op,
    request: w.request,
    state: async (tx, proof) => {
      const value = await w.state(tx, proof)
      const made = await post(tx, value)
      kept = made?.posting ?? null
      return { ...value, entry: made?.entry ?? null }
    },
    payload: (v) => ({ ...w.payload(v), entry: v.entry, ...(kept ? { posting: logged(kept) } : {}) }),
  }
}

// Issues an invoice and posts it: clients debited by the total, services
// and VAT collected credited. `invoice_transaction.issued` checks the entry.
export async function issue(input: Issue, deps: Deps, open: Open): Promise<Settled<Issued & { entry: string | null }> | Refused> {
  return write(deps, posting(issuing(input), (tx, v) => posted(tx, open(tx), v.invoice, 'issue', v.issued, `Invoice ${v.invoice}`)))
}

// Records a payment and posts it: the bank debited, clients credited. A
// merged payment posts nothing, since nothing new was paid.
export async function payment(input: Payment, deps: Deps, open: Open): Promise<Settled<Paid & { entry: string | null }> | Refused> {
  return write(deps, posting(paying(input), async (tx, v) =>
    v.merged ? null : posted(tx, open(tx), v.invoice, 'payment', v.at, `Payment of ${v.invoice}`, v.payment)))
}

// Voids an invoice and posts its credit note, reversing the issue.
// `invoice.voids` refuses it once a payment exists, and the credit note
// rolls back with it.
export async function annul(input: Void, deps: Deps, open: Open): Promise<Settled<Voided & { entry: string | null }> | Refused> {
  return write(deps, posting(voiding(input), (tx, v) =>
    posted(tx, open(tx), v.invoice, 'void', v.voided, `Credit note for ${v.invoice}, voided`)))
}
