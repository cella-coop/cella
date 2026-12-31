import { atomic, call, personal, refusal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { day, decide, words, type Moves } from '@cella/org-models'
import { unlevied } from '@cella/org-vat'
import { actions } from '../../shared/models/commands.ts'
import { event, evolve, summed, versions, type Act, type Acted, type Capture, type Captured, type Evolved, type Update, type Updated } from '../../shared/models/expense.ts'
import { held, rules, type Written } from '../../shared/models/rules.ts'
import { status } from '../../shared/models/status.ts'
import type { By, Open } from '../ports/index.ts'

type Command = keyof typeof actions
type Moving = Exclude<Command, 'expense:expense:capture' | 'expense:expense:update' | 'expense:body:save'>

// Each handler reaches the database only through the Expenses port, which
// `open` opens on the reader's connection for its load and on the write's
// transaction for the rest; the api hands it the pg driver. Each command
// takes a list of items and runs them as one call, each item's write a
// load, as its reader, a decide, an evolve and an append (architecture/code.md,
// "Handlers", "Plural calls"); the guards still judge each item as the
// notary settles it, the authority.

// The command read as the domain event its entry will be, by the actor
// on the verdict date. Its currency is the claim's own, never the base.
const happened = (op: Command, payload: Record<string, unknown>, by: By) =>
  event({ n: 0, op, actor: by.actor, date: by.today, payload, v: versions }, '')

// What expense's rules judge of an expense as evolve leaves it: the
// payload names its own currency and its whole amount, as each handler's
// does, but an edit's, which names those it was asked for.
const written = (op: Command, s: Evolved, by: By, asked?: { currency: string; amount: number }): Written => {
  const total = summed(s)
  const when = (d: string | null) => (d === null ? null : day(d))
  return {
    named: s.id,
    id: s.id,
    member: s.member,
    day: day(s.day),
    status: s.status,
    submitted: when(s.submitted),
    decided: when(s.decided),
    decider: s.decider,
    reimbursed: when(s.reimbursed),
    currency: s.currency,
    total,
    paid: asked?.currency ?? s.currency,
    amount: asked?.amount ?? total,
    to: op === 'expense:expense:refuse' ? 'refused' : 'approved',
    actor: by.actor,
    today: day(by.today),
  }
}

// Decides by expense's rules over the state evolve leaves, so a write
// they refuse is refused before anything is written, in the rule's words.
const decided = (op: Command, s: Evolved, by: By, asked?: { currency: string; amount: number }): Evolved => {
  const w = written(op, s, by, asked)
  const refused = decide(rules, op, w)
  if (refused) {
    const { reason, fix } = words(refused, w)
    throw refusal(reason, fix)
  }
  return s
}

// A category its jurisdiction's data offers none of, refused, naming
// those it does.
const charged = async (port: ReturnType<Open>, category: string): Promise<void> => {
  const offered = await port.categories()
  if (!offered.some((c) => c.code === category)) {
    throw refusal(`the jurisdiction charges no expense to ${category}`, `Name one of its categories: ${offered.map((c) => `${c.code} ${c.label}`).join(', ')}.`)
  }
}

// The member's label and receipt stand as commitments the notary makes
// as it settles; evolve reads only that they are there.
const pending = { $commit: '' }

// Captures a member's expense as a draft, in the circle it names, or the
// root's, and in the currency it names, or the coop's base: its number
// reserved, evolved from none, judged by the rules, then inserted. Its
// category is refused first where its jurisdiction's data offers none of
// that code, and the levies it names on its VAT where its jurisdiction
// does not stack them, before a number is spent; a claim naming none
// keeps no `levies`, so its entry is what it was before levies were held.
// `expense.captures` checks again it is the actor's own and spent on a
// day that has come; the expense-membership graft's trigger that the
// actor is an active member.
export const capturing = (input: Capture, open: Open): Write<Captured> => ({
  op: 'expense:expense:capture' satisfies Command,
  request: input,
  state: async (tx) => {
    const op = 'expense:expense:capture'
    const port = open(tx)
    await charged(port, input.category)
    const levies = input.levies?.length ? input.levies : null
    const wrong = levies && unlevied(levies, await port.levying())
    if (wrong) {
      throw refusal(wrong.reason, wrong.fix)
    }
    const { by, ...claim } = await port.claim(input.circle ?? null)
    const made: Captured = {
      ...claim, currency: input.currency ?? claim.currency, member: input.member, day: input.day, category: input.category,
      net: input.net, vat: input.vat, ...(levies ? { levies } : {}), amount: summed({ net: input.net, vat: input.vat, levies }),
    }
    const e = happened(op, { ...made, label: pending, receipt: input.receipt == null ? null : pending }, by)
    const next = decided(op, evolve(null, e!), by)
    await port.append(next, null, { label: input.label, receipt: input.receipt ?? null })
    return made
  },
  // The label and the receipt are the member's own: the log commits to
  // them, and the vault keeps them. Its figures, before VAT, the VAT and
  // each levy stacked on it, the log keeps as they are, for its fold.
  payload: (v) => ({
    ...v,
    label: personal('expense.expense.label', input.member, input.label),
    receipt: personal('expense.expense.receipt', input.member, input.receipt ?? null),
  }),
})

export async function capture(items: readonly Capture[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Captured>> {
  const op = 'expense:expense:capture'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => capturing(i, open)))
}

// Edits a member's draft in place, every field it is to hold, its
// circle, claimant and currency the claim's: loaded as its reader,
// evolved by the edit, judged by the rules, and written only where it is
// still a draft, so one over a draft submitted since changes no row and
// is refused. Its category and levies are refused first as a claim's
// are. `expense.updates` checks again it is the actor's own
// draft, spent on a day that has come, in its currency and for its
// total; an edit is no move, so the draft stays a draft.
export const updating = (input: Update, open: Open): Write<Updated, Evolved> => ({
  op: 'expense:expense:update' satisfies Command,
  request: input,
  load: loading(input.expense, open),
  state: async (tx, _, s) => {
    const op = 'expense:expense:update'
    const port = open(tx)
    await charged(port, input.category)
    const levies = input.levies?.length ? input.levies : null
    const wrong = levies && unlevied(levies, await port.levying())
    if (wrong) {
      throw refusal(wrong.reason, wrong.fix)
    }
    const by = await port.by()
    const made: Updated = {
      expense: s.id, circle: s.circle, member: s.member, day: input.day, category: input.category,
      currency: input.currency ?? s.currency, net: input.net, vat: input.vat, ...(levies ? { levies } : {}),
      amount: summed({ net: input.net, vat: input.vat, levies }),
    }
    const e = happened(op, { ...made, label: pending, receipt: input.receipt == null ? null : pending }, by)
    // Judged in the draft's own currency, which its append keeps, against
    // the one the edit names, as its guard judges the row it leaves.
    const next = decided(op, { ...evolve(s, e!), currency: s.currency }, by, made)
    if (!(await port.edit(next, { label: input.label, receipt: input.receipt ?? null }))) {
      throw refusal(`${s.id} moved on since it was read`)
    }
    return made
  },
  // The label and the receipt are the member's own, as a claim's are.
  payload: (v) => ({
    ...v,
    label: personal('expense.expense.label', v.member, input.label),
    receipt: personal('expense.expense.receipt', v.member, input.receipt ?? null),
  }),
})

export async function update(items: readonly Update[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Updated>> {
  const op = 'expense:expense:update'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => updating(i, open)))
}

// A move the lifecycle does not make from the status loaded, refused in
// `expense.moves`'s words before evolve's step would throw.
const movable = (op: Moving, s: Evolved): void => {
  const { from, to } = (status.moves as Moves)[op]
  if (!from.includes(s.status)) {
    throw refusal(s.status === to ? `${s.id} is ${s.status} already` : `${s.id} is ${s.status}, and cannot become ${to}`)
  }
}

// An expense as its reader loads it, before the write's transaction: one
// not there, or one they cannot read, refused in the same words, so a
// refusal never tells that an expense exists.
export const loading = (expense: string, open: Open) => async (db: Db): Promise<Evolved> => {
  const s = await open(db).load(expense)
  if (!s) {
    const { reason, fix } = words(held, { named: expense })
    throw refusal(reason, fix)
  }
  return s
}

// Moves an expense along its lifecycle: loaded as its reader, evolved by
// the command's event, judged by the rules, and appended only where it is
// still in the status it was loaded in, its version. It returns the
// expense's owning circle, which the guards read, its currency, its whole
// amount and the day.
const moving = (op: Moving, input: Act, open: Open): Write<Acted, Evolved> => ({
  op,
  request: input,
  load: loading(input.expense, open),
  state: async (tx, _, s) => {
    const port = open(tx)
    const by = await port.by()
    movable(op, s)
    const next = decided(op, evolve(s, happened(op, { expense: s.id }, by)!), by)
    if (!(await port.append(next, s.status))) {
      throw refusal(`${s.id} moved on since it was read`)
    }
    return { expense: s.id, circle: s.circle, currency: s.currency, amount: summed(s), day: by.today }
  },
  payload: (v) => ({ ...v }),
})

// A call of moves of `op`, each item one expense's, the atomic its label
// declares or its caller asks where the label leaves it to them.
const moves = (op: Moving, items: readonly Act[], deps: Deps, open: Open, asked?: boolean): Promise<Called<Acted>> =>
  call(deps, op, atomic(actions[op], asked), items.map((i) => moving(op, i, open)))

// Submits drafts for approval; `expense.submits` checks each is the actor's.
export async function submit(items: readonly Act[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Acted>> {
  return moves('expense:expense:submit', items, deps, open, o.atomic)
}

// Approves a submitted expense, spending the approver's budget for the
// month. The expense-transaction graft wraps it with the entry charging
// it, and the expense-membership graft checks the budget.
export const approving = (input: Act, open: Open): Write<Acted, Evolved> => moving('expense:expense:approve', input, open)

export async function approve(items: readonly Act[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Acted>> {
  return moves('expense:expense:approve', items, deps, open, o.atomic)
}

// Refuses submitted expenses; it posts nothing. A call is refused whole,
// or item by item where its caller asks (`atomic: false`).
export async function refuse(items: readonly Act[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Acted>> {
  return moves('expense:expense:refuse', items, deps, open, o.atomic)
}

// Reimburses an approved expense. The expense-transaction graft wraps it
// with the payment from the bank.
export const reimbursing = (input: Act, open: Open): Write<Acted, Evolved> => moving('expense:expense:reimburse', input, open)

export async function reimburse(items: readonly Act[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Acted>> {
  return moves('expense:expense:reimburse', items, deps, open, o.atomic)
}
