import { atomic, call, personal, refusal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { day, decide, words } from '@cella/org-models'
import { actions } from '../../shared/models/commands.ts'
import { event, evolve, figures, versions, type Evolved } from '../../shared/models/evolve.ts'
import type { Ran, Run } from '../../shared/models/payslip.ts'
import { prepared, rules, salaried, type Running } from '../../shared/models/rules.ts'
import type { By, Due, Open, Payslips } from '../ports/index.ts'

type Command = keyof typeof actions

// Each handler reaches the database only through the Payslips port,
// which `open` opens on the reader's connection for its load and on the
// write's transaction for the rest; the api hands it the pg driver. Each
// command takes a list of runs and runs them as one call, each item's
// write a load, as its reader for an approval and a payment, a decide, an
// evolve and an append
// (architecture/code.md, "Handlers", "Plural calls"), as expense's are; the
// guards and the triggers still judge each item as the notary settles it,
// the authority.

// A personal value the notary commits to as it settles; evolve reads only
// that it is there.
const pending = { $commit: '' }

// What payslip's rules judge of a run as evolve leaves it, by the actor
// on the verdict date; what only SQL's rules read, none.
const judged = (s: Evolved, by: By): Running => ({
  month: s.month,
  run: s.month,
  generated: day(s.generated),
  approved: s.approved === null ? null : day(s.approved),
  approver: s.approver,
  paid: s.paid === null ? null : day(s.paid),
  actor: by.actor,
  today: day(by.today),
  currencies: null,
  top: null,
  bottom: null,
  ratio: null,
})

// The command read as the domain event its entry will be, by `actor` on
// the verdict date, evolved on the run loaded, none for a generation, and
// decided by payslip's rules over what evolve leaves, so a write they
// refuse is refused before anything is written, in the rule's words, its
// reason and its fix with the values it read.
const decided = (op: Command, s: Evolved | null, payload: Record<string, unknown>, actor: string, by: By): Evolved => {
  const e = event({ n: 0, op, actor, date: by.today, payload, v: versions }, '')
  if (!e) {
    throw new Error(`payslip: ${op} is no event of a run`)
  }
  const after = evolve(s, e)
  const state = judged(after, by)
  const refused = decide(rules, op, state)
  if (refused) {
    const { reason, fix } = words(refused, state)
    throw refusal(reason, fix)
  }
  return after
}

// Appends what evolve left only where the run is still approved and paid
// as it was loaded, its version, and returns the run's day of this write,
// its owning circle, how many payslips it holds, their gross and its one
// currency, `payslip.currency`'s: its gross sums like with like, never
// unlike currencies, until foreign exchange is built.
async function appended(port: Payslips, next: Evolved, from: Evolved | null, dues: Due[], day: string): Promise<Ran> {
  const circle = await port.append(next, from, dues)
  if (circle === null) {
    throw refusal(`${next.month}'s run moved on since it was read`)
  }
  return { month: next.month, day, circle, ...(await port.tally(next.month)) }
}

// A month's run as its reader loads it, before the write's transaction:
// none, or one they cannot read, refused in its guards' words, the same
// for both, so a refusal never tells that a run exists.
const loading = (month: string, open: Open) => async (db: Db): Promise<Evolved> => {
  const s = await open(db).load(month)
  if (!s) {
    const { reason, fix } = words(prepared, { month })
    throw refusal(reason, fix)
  }
  return s
}

// Each payslip's figures as the payload commits to them, its member the
// subject, so the log keeps a salted digest of every member's pay, and its
// currency as it is.
type Figures = Record<string, unknown>[]

const committing = (dues: Due[]): Figures =>
  dues.map((d) => ({
    member: d.member,
    currency: d.currency,
    ...Object.fromEntries(figures.map((f) => [f, personal(`payslip.payslip.${f}`, d.member, d[f])])),
  }))

// Prepares a month's run on the verdict date: one payslip for each
// salaried member, what `payslip.due` says they are due, each one's
// figures committed to in the payload beside the run's totals. A month
// with a run already is refused before evolve's step would throw, in
// `payslip.once`'s words; one whose salaries name several currencies, in
// `payslip.currency`'s, and one with no salaried member, in its guard's,
// before anything is written. The payslip-timesheet graft wraps it with
// the hours of their approved months, which it requires. The payload
// names the run's circle, as its INSERT wrote it, which the guards read.
// Whether the month holds a run is read inside the write's transaction,
// which sees every run, so one its reader cannot read still refuses it.
export const generating = (input: Run, open: Open): Write<Ran> => {
  let committed: Figures = []
  return {
    op: 'payslip:run:generate' satisfies Command,
    request: input,
    state: async (tx) => {
      const op = 'payslip:run:generate'
      const port = open(tx)
      const run = await port.load(input.month)
      const by = await port.by()
      if (run) {
        throw refusal(`the ${input.month} run was prepared on ${run.generated}`)
      }
      await port.currency(input.month)
      const dues = await port.dues(input.month)
      if (!dues.length) {
        const { reason, fix } = words(salaried, { month: input.month })
        throw refusal(reason, fix)
      }
      const slips = dues.map((d) => ({ member: d.member, currency: d.currency, ...Object.fromEntries(figures.map((f) => [f, pending])) }))
      const next = decided(op, null, { month: input.month, figures: slips }, by.actor, by)
      committed = committing(dues)
      return appended(port, next, null, dues, next.generated)
    },
    payload: (v) => ({ ...v, figures: committed }),
  }
}

// A call of generations, one run each, all or nothing.
export async function generate(items: readonly Run[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Ran>> {
  const op = 'payslip:run:generate'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => generating(i, open)))
}

// Sets the minutes each payslip of a month's run was worked, inside the
// write that generates it, and returns their sum: what a graft that times
// the run, as payslip-timesheet does from approved months, gives it. A
// member the run holds no payslip of is passed over.
export async function timing(tx: Db, month: string, minutes: { member: string; minutes: number }[], open: Open): Promise<number> {
  return open(tx).time(month, minutes)
}

// Approves a run on the verdict date, as the actor: loaded as its reader,
// evolved by the approval, judged by the rules, and appended only where
// it is still unapproved and unpaid as it was loaded. One approved
// already is refused before evolve's step would throw, in
// `payslip.approved_once`'s words; `payslip.approves` checks again that
// its pay keeps within the coop's ratio. The payslip-transaction graft
// wraps it with the entry accruing its pay. The payload names the run's
// circle, read from it, which the guards read; an approval of no run is
// refused in the words of its guard.
export const approving = (input: Run, actor: string, open: Open): Write<Ran, Evolved> => ({
  op: 'payslip:run:approve' satisfies Command,
  request: input,
  load: loading(input.month, open),
  state: async (tx, _, s) => {
    const op = 'payslip:run:approve'
    const port = open(tx)
    const by = await port.by()
    if (s.approved) {
      throw refusal(`the ${s.month} run was approved on ${s.approved}`)
    }
    const next = decided(op, s, { month: s.month }, actor, by)
    return appended(port, next, s, [], next.approved!)
  },
  payload: (v) => ({ ...v }),
})

// A call of approvals, one run each, all or nothing.
export async function approve(items: readonly Run[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Ran>> {
  const op = 'payslip:run:approve'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => approving(i, deps.actor, open)))
}

// Pays an approved run on the verdict date: loaded as its reader, evolved
// by the payment, judged by the rules, and appended only where it is
// still approved and unpaid as it was loaded. One paid already or not
// approved is refused before evolve's step would throw, in
// `payslip.stays`' words. The payslip-transaction graft wraps it with the
// payment from the bank. The payload names the run's circle, read from
// it, which the guards read; a payment of no run is refused in the words
// of its guard.
export const paying = (input: Run, open: Open): Write<Ran, Evolved> => ({
  op: 'payslip:run:pay' satisfies Command,
  request: input,
  load: loading(input.month, open),
  state: async (tx, _, s) => {
    const op = 'payslip:run:pay'
    const port = open(tx)
    const by = await port.by()
    if (s.paid) {
      throw refusal(`the ${s.month} run was paid on ${s.paid}`)
    }
    if (!s.approved) {
      throw refusal(`the ${s.month} run is not approved`)
    }
    const next = decided(op, s, { month: s.month }, by.actor, by)
    return appended(port, next, s, [], next.paid!)
  },
  payload: (v) => ({ ...v }),
})

// A call of payments, one run each, all or nothing.
export async function pay(items: readonly Run[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Ran>> {
  const op = 'payslip:run:pay'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => paying(i, open)))
}
