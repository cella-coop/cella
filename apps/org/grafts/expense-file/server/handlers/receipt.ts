import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Db, type Deps } from '@cella/org-db'
import { capturing } from '@cella/org-expense/api'
import type { Captured, actions as claims } from '@cella/org-expense/models'
import { committed, request, storing } from '@cella/org-file/api'
import type { Stored } from '@cella/org-file/models'
import { decide } from '@cella/org-models'
import type { actions } from '../../shared/models/actions.ts'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import type { Attach, Attached, Claim } from '../../shared/models/receipt.ts'
import { rules } from '../../shared/models/rules.ts'
import type { Open, Receipts } from '../ports/index.ts'

type Op = 'expense:expense:capture' | 'expense-file:expense:attach'

// Attaches a receipt to an expense: the expense and its receipts loaded,
// one not there refused before anything is stored, in the guard's words;
// the receipt stored about the acting member by the file feat's published
// write; the command read as its domain event, `receipted`, by the actor
// on the verdict date, and evolved on the receipts loaded; judged by
// expense-file's rules over the link evolve made, in the rule's words;
// and appended. The guard, `expense_file.attaches`, judges it again as
// the notary settles it, the authority, and alone checks that the file
// was uploaded by this write as the member's receipt. It returns the
// expense's circle, which the guards read, and the receipt stored.
async function attaching(tx: Db, receipts: Receipts, op: Op, expense: string, input: Attach['file'], actor: string): Promise<{ circle: string; stored: Stored }> {
  const { expense: x, linked, by } = await receipts.load(expense)
  if (!x) {
    throw refusal(`no expense ${expense}`)
  }
  const stored = await storing(tx, { ...input, class: 'expense-receipt', subject: actor }, actor)
  const e = event({ n: 0, op, actor: by.actor, date: by.today, payload: { expense: x.id, file: stored.file }, v: versions })!
  const next = evolve(linked, e).get(stored.file)!
  const refused = decide(rules, op, {
    action: op,
    file: stored.file,
    id: x.id,
    member: x.member,
    status: x.status,
    attached: next.expense === x.id ? next.file : null,
    actor: by.actor,
  })
  if (refused) {
    throw refusal(refused.refuse.reason, refused.refuse.fix)
  }
  await receipts.append(next)
  return { circle: x.circle, stored }
}

// Claims an expense with its receipt in one write, replacing the expense
// feat's capture: the claim, by the expense feat's own load, decide,
// evolve and append, then the receipt attached to it. The log commits to
// the receipt's name and BLAKE3, as to the claim's label.
export async function capture(input: Claim, deps: Deps, open: Open): Promise<Outcome<(typeof claims)['expense:expense:capture'], Captured & { file?: string }>> {
  const { file, ...claim } = input
  const w = capturing(claim)
  let stored: Stored | null = null
  return write(deps, {
    op: w.op,
    request: { ...claim, file: file ? request(file) : null },
    state: async (tx, proof) => {
      const value = await w.state(tx, proof)
      stored = file ? (await attaching(tx, open(tx), w.op as Op, value.expense, file, deps.actor)).stored : null
      return stored ? { ...value, file: stored.file } : value
    },
    payload: (v) => ({ ...w.payload(v), ...(stored && file ? { ...committed(stored, file.name), expense: v.expense } : {}) }),
  })
}

const op = 'expense-file:expense:attach' satisfies keyof typeof actions

// Attaches a receipt to an expense already claimed, its member's own,
// naming the expense's circle, which the guards read.
export async function attach(input: Attach, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Attached & { circle: string }>> {
  let stored: Stored | null = null
  return write(deps, {
    op,
    request: { expense: input.expense, file: request(input.file) },
    state: async (tx) => {
      const made = await attaching(tx, open(tx), op, input.expense, input.file, deps.actor)
      stored = made.stored
      return { expense: input.expense, file: stored.file, circle: made.circle }
    },
    payload: (v) => ({ ...(stored ? committed(stored, input.file.name) : {}), expense: v.expense, circle: v.circle }),
  })
}
