import type { Outcome } from '@cella/org-actions'
import { personal, refusal, write, type Deps, type Write } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Act, Acted, Capture, Captured } from '../../shared/models/expense.ts'
import type { Open } from '../ports/index.ts'

type Action = keyof typeof actions
type Out<O extends Action, T> = Promise<Outcome<(typeof actions)[O], T>>

// Each handler reaches the database only through the Expenses port, which
// `open` opens on the write's transaction; the api hands it the pg driver.

// Captures a member's expense as a draft, in the circle it names, or the
// root's. `expense.captures` checks it is
// the actor's own and spent on a day that has come; the expense-membership
// graft's trigger that the actor is an active member.
export const capturing = (input: Capture, open: Open): Write<Captured> => ({
  op: 'expense:expense:capture' satisfies Action,
  request: input,
  state: (tx) => open(tx).capture(input),
  // The label and the receipt are the member's own: the log commits to
  // them, and the vault keeps them. Its figures, before VAT and the VAT,
  // the log keeps as they are, for its fold.
  payload: (v) => ({
    ...v,
    label: personal('expense.expense.label', input.member, input.label),
    receipt: personal('expense.expense.receipt', input.member, input.receipt ?? null),
  }),
})

export async function capture(input: Capture, deps: Deps, open: Open): Out<'expense:expense:capture', Captured> {
  return write(deps, capturing(input, open))
}

// An expense moved, its owning circle named in the payload, which the
// guards read; a move of no expense is refused in the words of its guards.
const moved = (acted: Acted | null, input: Act): Acted => {
  if (!acted) {
    throw refusal(`no expense ${input.expense}`)
  }
  return acted
}

// Submits a draft for approval; `expense.submits` checks it is the actor's.
export async function submit(input: Act, deps: Deps, open: Open): Out<'expense:expense:submit', Acted> {
  return write(deps, {
    op: 'expense:expense:submit' satisfies Action,
    request: input,
    state: async (tx) => moved(await open(tx).move(input.expense, 'submitted'), input),
    payload: (v) => ({ ...v }),
  })
}

// Approves a submitted expense, spending the approver's budget for the
// month. The expense-transaction graft wraps it with the entry charging
// it, and the expense-membership graft checks the budget.
export const approving = (input: Act, actor: string, open: Open): Write<Acted> => ({
  op: 'expense:expense:approve' satisfies Action,
  request: input,
  state: async (tx) => moved(await open(tx).move(input.expense, 'approved', actor), input),
  payload: (v) => ({ ...v }),
})

export async function approve(input: Act, deps: Deps, open: Open): Out<'expense:expense:approve', Acted> {
  return write(deps, approving(input, deps.actor, open))
}

// Refuses a submitted expense; it posts nothing.
export async function refuse(input: Act, deps: Deps, open: Open): Out<'expense:expense:refuse', Acted> {
  return write(deps, {
    op: 'expense:expense:refuse' satisfies Action,
    request: input,
    state: async (tx) => moved(await open(tx).move(input.expense, 'refused', deps.actor), input),
    payload: (v) => ({ ...v }),
  })
}

// Reimburses an approved expense. The expense-transaction graft wraps it
// with the payment from the bank.
export const reimbursing = (input: Act, open: Open): Write<Acted> => ({
  op: 'expense:expense:reimburse' satisfies Action,
  request: input,
  state: async (tx) => moved(await open(tx).move(input.expense, 'reimbursed'), input),
  payload: (v) => ({ ...v }),
})

export async function reimburse(input: Act, deps: Deps, open: Open): Out<'expense:expense:reimburse', Acted> {
  return write(deps, reimbursing(input, open))
}
