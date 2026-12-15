import { atomic, call, personal, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { day, decide } from '@cella/org-models'
import { actions } from '../../shared/models/actions.ts'
import { event, evolve, key, versions, type Evolved, type Month } from '../../shared/models/evolve.ts'
import { rules } from '../../shared/models/rules.ts'
import type { Approved, Correct, Corrected, Log, Logged, Period, Submitted } from '../../shared/models/timesheet.ts'
import type { By, Open, Timesheets } from '../ports/index.ts'

type Action = keyof typeof actions
type Asked = { atomic?: boolean }

// Each handler reaches the database only through the Timesheets port,
// which `open` opens on the write's transaction; the api hands it the pg
// driver. Each command takes a list of items and runs them as one call,
// each log's, correction's, submission's and approval's write a load, a
// decide, an evolve and an append (architecture.md, "Handlers", "Plural
// calls"); the guards still judge each item as the notary settles it,
// the authority.

// A call of `op`, one write for each item, the atomic its label declares
// or its caller asks where the label leaves it to them.
const calling = <I, T>(op: Action, items: readonly I[], deps: Deps, o: Asked, spec: (input: I) => Write<T>): Promise<Called<T>> =>
  call(deps, op, atomic(actions[op], o.atomic), items.map(spec))

// The command read as the domain event its entry will be, by the actor
// on the verdict date.
const happened = (op: Action, payload: Record<string, unknown>, by: By) =>
  event({ n: 0, op, actor: by.actor, date: by.today, payload, v: versions })!

// Decides by timesheet's rules over what evolve leaves, so a write they
// refuse is refused before anything is written, in the rule's words
// after what it judged, the entry or the month, so a week of entries
// names the day refused.
const decided = (op: Action, what: string, state: Record<string, unknown>) => {
  const refused = decide(rules, op, state)
  if (refused) {
    throw refusal(`${what}: ${refused.refuse.reason}`, refused.refuse.fix)
  }
}

// Appends what evolve left only where each month it holds is still as
// approved as it was loaded, its version, the entry it adds or corrects
// taking the minutes given.
const appended = async (port: Timesheets, next: Evolved, from: Evolved, minutes: number | null, what: string) => {
  if (!(await port.append(next, from, minutes))) {
    throw refusal(`${what} moved on since it was read`)
  }
}

// The minutes a log or a correction brings an entry to stand as a
// commitment the notary makes as it settles; evolve reads only that it is
// there.
const pending = { $commit: '' }

// The first day after a month, as `timesheet.period_end` makes it.
const end = (month: string) => {
  const [y, m] = month.split('-').map(Number)
  return `${m === 12 ? y + 1 : y}-${String((m % 12) + 1).padStart(2, '0')}-01`
}

// An approved month, refused before evolve in its trigger's words, with
// what follows them.
const approved = (m: Month | undefined, then = '') => {
  if (m?.approved) {
    throw refusal(`the member's ${m.month} in ${m.circle} was approved on ${m.approved}${then}`)
  }
}

// Logs an entry: its id reserved and its month loaded, evolved, judged
// by the rules, then inserted, the feat's trigger making the member's
// month in the entry's circle if it is the month's first there. A log
// into an approved month is refused before evolve in that trigger's
// words; `timesheet.logs` checks again that it is the actor's own time, on
// a day that has come. A graft that files the entry under something of
// its own, as a project, runs this in its own write.
export const logging = (input: Log, open: Open): Write<Logged> => ({
  op: 'timesheet:entry:log' satisfies Action,
  request: input,
  state: async (tx) => {
    const op = 'timesheet:entry:log'
    const port = open(tx)
    const { entry, circle, state: s, by } = await port.claim(input)
    approved(s.months.get(key({ member: input.member, month: input.day.slice(0, 7), circle })), ': it takes no new entries')
    const made = { entry, circle, member: input.member, day: input.day, billable: input.billable, note: input.note ?? '' }
    const next = evolve(s, happened(op, { ...made, minutes: pending }, by))
    decided(op, `the entry on ${input.day}`, { member: input.member, day: day(input.day), actor: by.actor, today: day(by.today) })
    await appended(port, next, s, input.minutes, `the member's ${input.day.slice(0, 7)} in ${circle}`)
    return { entry, circle, member: input.member, day: input.day, minutes: input.minutes, billable: input.billable }
  },
  // The note is a work record, logged as written; the minutes are
  // personal, so the log keeps their commitment and the vault the minutes.
  payload: (v) => ({ ...v, note: input.note ?? '', minutes: personal('timesheet.entry.minutes', v.member, v.minutes) }),
})

export async function log(items: readonly Log[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Logged>> {
  return calling('timesheet:entry:log', items, deps, o, (i) => logging(i, open))
}

// Corrects an entry by lowering its time to the minutes given, to none
// where none was worked; a correction to more than it holds leaves it as
// it is. The entry and its month are loaded, evolved, judged by the rules
// and appended: one of no entry is refused in the words of its guard, one
// in an approved month in `timesheet.lowers`' words, before evolve;
// `timesheet.corrects` checks again that it is the actor's own entry, and
// `timesheet.lowers` that it only lowers. A graft that corrects it under
// a write of its own runs this. The payload names the entry's circle,
// read from it, which the guards read.
export const correcting = (input: Correct, open: Open): Write<Corrected> => ({
  op: 'timesheet:entry:correct' satisfies Action,
  request: input,
  state: async (tx) => {
    const op = 'timesheet:entry:correct'
    const port = open(tx)
    const { state: s, by } = await port.load(input.entry)
    const t = [...s.entries.values()][0]
    if (!t) {
      throw refusal(`no entry ${input.entry}`)
    }
    approved([...s.months.values()][0], ': its entries stand')
    const next = evolve(s, happened(op, { entry: t.id, member: t.member, minutes: pending }, by))
    decided(op, `entry ${t.id}`, { entry: t.id, member: t.member, actor: by.actor })
    await appended(port, next, s, input.minutes, `entry ${t.id}`)
    return { ...input, member: t.member, day: t.day, circle: t.circle }
  },
  // The minutes an entry is brought to are its member's, as logged.
  payload: (v) => ({ ...v, minutes: personal('timesheet.entry.minutes', v.member, v.minutes) }),
})

export async function correct(items: readonly Correct[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Corrected>> {
  return calling('timesheet:entry:correct', items, deps, o, (i) => correcting(i, open))
}

// Loads a member's month in a circle, refuses it as `ready` does, evolves
// it by the command's event, judged by the rules over what evolve leaves,
// and appends it only where it is still as approved as it was loaded. It
// returns the month evolve left.
const moving = async (port: Timesheets, op: Action, input: Period, ready: (m: Month | undefined) => void, judged: (m: Month, entries: number, by: By) => Record<string, unknown>) => {
  const { state: s, entries, by } = await port.month(input)
  ready(s.months.get(key(input)))
  const next = evolve(s, happened(op, { member: input.member, month: input.month, circle: input.circle }, by))
  const m = next.months.get(key(input))!
  decided(op, `the member's ${input.month} in ${input.circle}`, judged(m, entries, by))
  await appended(port, next, s, null, `the member's ${input.month} in ${input.circle}`)
  return m
}

// Submits a member's month in a circle on the verdict date; submitting
// again keeps the first day, and an approved month is refused before
// evolve in `timesheet.stays_approved`' words. `timesheet.submits` checks
// again it is the actor's own and has time of that circle in it; their
// month of another circle stays as it stands. A graft that submits it
// under a write of its own runs this.
export const submitting = (input: Period, open: Open): Write<Submitted> => ({
  op: 'timesheet:period:submit' satisfies Action,
  request: input,
  state: async (tx) => {
    const m = await moving(open(tx), 'timesheet:period:submit', input, (m) => approved(m), (m, entries, by) => ({
      member: input.member,
      actor: by.actor,
      period: m.member,
      submitted: m.submitted === null ? null : day(m.submitted),
      entries,
    }))
    return { ...input, submitted: m.submitted! }
  },
  payload: (v) => ({ ...v }),
})

export async function submit(items: readonly Period[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Submitted>> {
  return calling('timesheet:period:submit', items, deps, o, (i) => submitting(i, open))
}

// Approves a member's submitted month in a circle on the verdict date,
// closing it to new entries of that circle: the append takes the period's
// row, so a log into it waits for the approval or is refused after it. A
// month not there, approved already or not submitted is refused before
// evolve, in the words of `timesheet.approves` and
// `timesheet.stays_approved`. The payload names the circle, whose scope
// the approve-time mandate must cover. `timesheet.approves` checks again
// it was submitted, its month is over and the approver is not its member.
const approving = (input: Period, open: Open): Write<Approved> => ({
  op: 'timesheet:period:approve' satisfies Action,
  request: input,
  state: async (tx) => {
    const ready = (m: Month | undefined) => {
      if (!m) {
        throw refusal(`the member has no timesheet for ${input.month} in ${input.circle}`)
      }
      approved(m)
      if (!m.submitted) {
        throw refusal(`the member's ${m.month} in ${m.circle} is not submitted`)
      }
    }
    const m = await moving(open(tx), 'timesheet:period:approve', input, ready, (m, _, by) => ({
      member: m.member,
      approved: m.approved === null ? null : day(m.approved),
      approver: m.approver,
      end: day(end(m.month)),
      actor: by.actor,
      today: day(by.today),
    }))
    return { ...input, approved: m.approved! }
  },
  payload: (v) => ({ ...v }),
})

export async function approve(items: readonly Period[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Approved>> {
  return calling('timesheet:period:approve', items, deps, o, (i) => approving(i, open))
}
