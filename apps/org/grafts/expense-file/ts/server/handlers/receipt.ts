import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Db, type Deps } from '@cella/org-db'
import { capturing } from '@cella/org-expense/api'
import type { Captured, actions as claims } from '@cella/org-expense/models'
import { committed, request, storing } from '@cella/org-file/api'
import type { Stored } from '@cella/org-file/models'
import type { actions } from '../../shared/models/actions.ts'
import type { Attach, Attached, Claim } from '../../shared/models/receipt.ts'
import type { Open, Receipts } from '../ports/index.ts'

// Stores a receipt about the acting member and attaches it to the expense.
async function attaching(tx: Db, receipts: Receipts, expense: string, input: Attach['file'], actor: string): Promise<Stored> {
  const stored = await storing(tx, { ...input, class: 'expense-receipt', subject: actor }, actor)
  await receipts.attach(expense, stored.file)
  return stored
}

// Claims an expense with its receipt in one write, replacing the expense
// feat's capture: the claim, then the receipt stored and attached. The
// log commits to the receipt's name and BLAKE3, as to the claim's label;
// `expense_file.attaches` checks the receipt is the member's own.
export async function capture(input: Claim, deps: Deps, open: Open): Promise<Outcome<(typeof claims)['expense:expense:capture'], Captured & { file?: string }>> {
  const { file, ...claim } = input
  const w = capturing(claim)
  let stored: Stored | null = null
  return write(deps, {
    op: w.op,
    request: { ...claim, file: file ? request(file) : null },
    state: async (tx, proof) => {
      const value = await w.state(tx, proof)
      stored = file ? await attaching(tx, open(tx), value.expense, file, deps.actor) : null
      return stored ? { ...value, file: stored.file } : value
    },
    payload: (v) => ({ ...w.payload(v), ...(stored && file ? { ...committed(stored, file.name), expense: v.expense } : {}) }),
  })
}

const op = 'expense-file:expense:attach' satisfies keyof typeof actions

// Attaches a receipt to an expense already claimed, its member's own,
// naming the expense's circle, which the guards read. An expense that
// does not exist is refused in the words of `expense_file.attaches`
// before anything is stored.
export async function attach(input: Attach, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Attached & { circle: string }>> {
  let stored: Stored | null = null
  return write(deps, {
    op,
    request: { expense: input.expense, file: request(input.file) },
    state: async (tx) => {
      const receipts = open(tx)
      const circle = await receipts.circle(input.expense)
      if (circle === undefined) {
        throw refusal(`no expense ${input.expense}`)
      }
      stored = await attaching(tx, receipts, input.expense, input.file, deps.actor)
      return { expense: input.expense, file: stored.file, circle }
    },
    payload: (v) => ({ ...(stored ? committed(stored, input.file.name) : {}), expense: v.expense, circle: v.circle }),
  })
}
