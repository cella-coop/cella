import type { Outcome } from '@cella/org-actions'
import { personal, write, type Db, type Deps, type Write } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Act, Acted, Capture, Captured } from '../../shared/models/expense.ts'

type Action = keyof typeof actions
type Out<O extends Action, T> = Promise<Outcome<(typeof actions)[O], T>>

// Captures a member's expense as a draft, in the circle it names, or the
// root's. `expense.captures` checks it is
// the actor's own and spent on a day that has come; the expense-membership
// graft's trigger that the actor is an active member.
export const capturing = (input: Capture): Write<Captured> => ({
  op: 'expense:expense:capture' satisfies Action,
  request: input,
  state: async (tx) => {
    const { rows } = await tx.query<{ id: string; circle: string; net: string; vat: string | null; total: string }>(
      `INSERT INTO expense.expense AS e (member, day, label, category, net, vat, receipt, circle)
       VALUES ($1, $2, $3, $4, cella.amount($5), cella.amount($6), $7, coalesce($8, circle.assembly()))
       RETURNING e.id, e.circle, cella.cents(e.net) AS net, cella.cents(e.vat) AS vat, expense.total(e) AS total`,
      [input.member, input.day, input.label, input.category, input.net, input.vat, input.receipt, input.circle ?? null],
    )
    const r = rows[0]
    return {
      expense: r.id, circle: r.circle, member: input.member, day: input.day, category: input.category,
      net: Number(r.net), vat: r.vat === null ? null : Number(r.vat), amount: Number(r.total),
    }
  },
  // The label and the receipt are the member's own: the log commits to
  // them, and the vault keeps them. Its figures, before VAT and the VAT,
  // the log keeps as they are, for its fold.
  payload: (v) => ({
    ...v,
    label: personal('expense.expense.label', input.member, input.label),
    receipt: personal('expense.expense.receipt', input.member, input.receipt ?? null),
  }),
})

export async function capture(input: Capture, deps: Deps): Out<'expense:expense:capture', Captured> {
  return write(deps, capturing(input))
}

// Moves an expense to a status on the verdict date, as the actor, and
// returns its owning circle, its total and the day.
async function move(tx: Db, expense: string, set: string, actor?: string): Promise<Acted> {
  const { rows } = await tx.query<{ circle: string; total: string; day: string }>(
    `UPDATE expense.expense AS e SET ${set} WHERE e.id = $1
     RETURNING e.circle, expense.total(e) AS total, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS day`,
    actor ? [expense, actor] : [expense],
  )
  return { expense, circle: rows[0]?.circle ?? '', amount: Number(rows[0]?.total ?? 0), day: rows[0]?.day ?? '' }
}

// Submits a draft for approval; `expense.submits` checks it is the actor's.
export async function submit(input: Act, deps: Deps): Out<'expense:expense:submit', Acted> {
  return write(deps, {
    op: 'expense:expense:submit' satisfies Action,
    request: input,
    state: (tx) => move(tx, input.expense, `status = 'submitted', submitted = cella.verdict_date()`),
    payload: (v) => ({ ...v }),
  })
}

// Approves a submitted expense, spending the approver's budget for the
// month. The expense-transaction graft wraps it with the entry charging
// it, and the expense-membership graft checks the budget.
export const approving = (input: Act, actor: string): Write<Acted> => ({
  op: 'expense:expense:approve' satisfies Action,
  request: input,
  state: (tx) => move(tx, input.expense, `status = 'approved', decided = cella.verdict_date(), decider = $2`, actor),
  payload: (v) => ({ ...v }),
})

export async function approve(input: Act, deps: Deps): Out<'expense:expense:approve', Acted> {
  return write(deps, approving(input, deps.actor))
}

// Refuses a submitted expense; it posts nothing.
export async function refuse(input: Act, deps: Deps): Out<'expense:expense:refuse', Acted> {
  return write(deps, {
    op: 'expense:expense:refuse' satisfies Action,
    request: input,
    state: (tx) => move(tx, input.expense, `status = 'refused', decided = cella.verdict_date(), decider = $2`, deps.actor),
    payload: (v) => ({ ...v }),
  })
}

// Reimburses an approved expense. The expense-transaction graft wraps it
// with the payment from the bank.
export const reimbursing = (input: Act): Write<Acted> => ({
  op: 'expense:expense:reimburse' satisfies Action,
  request: input,
  state: (tx) => move(tx, input.expense, `status = 'reimbursed', reimbursed = cella.verdict_date()`),
  payload: (v) => ({ ...v }),
})

export async function reimburse(input: Act, deps: Deps): Out<'expense:expense:reimburse', Acted> {
  return write(deps, reimbursing(input))
}
