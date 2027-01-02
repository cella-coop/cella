import { atomic, call, personal, refusal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { day, decide, words } from '@cella/org-models'
import { actions } from '../../shared/models/commands.ts'
import { event, evolve, key, versions, type Evolved, type Month } from '../../shared/models/evolve.ts'
import { entered, rules, sheeted } from '../../shared/models/rules.ts'
import type { Approved, Correct, Corrected, Log, Logged, Period, Submitted } from '../../shared/models/timesheet.ts'
import type { By, Open, Timesheets } from '../ports/index.ts'

type Command = keyof typeof actions
type Asked = { atomic?: boolean }

// Each handler reaches the database only through the Timesheets port,
// which `open` opens on the reader's connection for its load and on the
// write's transaction for the rest; the api hands it the pg driver. Each
// command takes a list of items and runs them as one call, each log's,
// correction's, submission's and approval's write a load, as its reader
// but a log's, a decide, an evolve and an append (architecture/code.md, "Handlers", "Plural
// calls"); the guards still judge each item as the notary settles it,
// the authority.

// A call of `op`, one write for each item, the atomic its label declares
// or its caller asks where the label leaves it to them.
const calling = <I, T, L>(op: Command, items: readonly I[], deps: Deps, o: Asked, spec: (input: I) => Write<T, L>): Promise<Called<T>> =>
  call(deps, op, atomic(actions[op], o.atomic), items.map(spec))

// The command read as the domain event its entry will be, by the actor
// on the verdict date.
const happened = (op: Command, payload: Record<string, unknown>, by: By) =>
  event({ n: 0, op, actor: by.actor, date: by.today, payload, v: versions })!

// Decides by timesheet's rules over what evolve leaves, so a write they
// refuse is refused before anything is written, in the rule's words, its
// reason and its fix with the values it read, so a week of entries names
// the day refused.
const decided = (op: Command, state: Record<string, unknown>) => {
  const refused = decide(rules, op, state)
  if (refused) {
    const { reason, fix } = words(refused, state)
    throw refusal(reason, fix)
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

// Logs an entry: its id reserved and its month loaded inside the write's
// transaction, beside the number it reserves, evolved, judged by the
// rules, then inserted, the feat's trigger making the member's
// month in the entry's circle if it is the month's first there. A log
// into an approved month is refused before evolve in that trigger's
// words; `timesheet.logs` checks again that it is on a day that has come,
// and core's guard on its power judges whose time it is. A graft that
// files the entry under something of its own, as a project, runs this in
// its own write.
export const logging = (input: Log, open: Open): Write<Logged> => ({
  op: 'timesheet:entry:log' satisfies Command,
  request: input,
  state: async (tx) => {
    const op = 'timesheet:entry:log'
    const port = open(tx)
    const { entry, circle, state: s, by } = await port.claim(input)
    approved(s.months.get(key({ member: input.member, month: input.day.slice(0, 7), circle })), ': it takes no new entries')
    const made = { entry, circle, member: input.member, day: input.day, billable: input.billable, note: input.note ?? '' }
    const next = evolve(s, happened(op, { ...made, minutes: pending }, by))
    decided(op, { member: input.member, day: day(input.day), actor: by.actor, today: day(by.today) })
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

// An entry and its month as their reader loads them, before the write's
// transaction: an entry not there, or one they cannot read, refused in the
// same words, so a refusal never tells that an entry exists.
export const loading = (entry: string, open: Open) => async (db: Db): Promise<Evolved> => {
  const s = await open(db).load(entry)
  if (!s) {
    const { reason, fix } = words(entered, { named: entry })
    throw refusal(reason, fix)
  }
  return s
}

// Corrects an entry by lowering its time to the minutes given, to none
// where none was worked; a correction to more than it holds leaves it as
// it is. The entry and its month are loaded as its reader, evolved,
// judged by the rules and appended: one of no entry is refused in the
// words of its guard, one in an approved month in `timesheet.lowers`'
// words, before evolve;
// `timesheet.corrects` checks again that it is the actor's own entry, and
// `timesheet.lowers` that it only lowers. A graft that corrects it under
// a write of its own runs this. The payload names the entry's circle,
// read from it, which the guards read.
export const correcting = (input: Correct, open: Open): Write<Corrected, Evolved> => ({
  op: 'timesheet:entry:correct' satisfies Command,
  request: input,
  load: loading(input.entry, open),
  state: async (tx, _, s) => {
    const op = 'timesheet:entry:correct'
    const port = open(tx)
    const by = await port.by()
    const t = [...s.entries.values()][0]
    approved([...s.months.values()][0], ': its entries stand')
    const next = evolve(s, happened(op, { entry: t.id, member: t.member, minutes: pending }, by))
    decided(op, { named: input.entry, entry: t.id, member: t.member, actor: by.actor })
    await appended(port, next, s, input.minutes, `entry ${t.id}`)
    return { ...input, member: t.member, day: t.day, circle: t.circle }
  },
  // The minutes an entry is brought to are its member's, as logged.
  payload: (v) => ({ ...v, minutes: personal('timesheet.entry.minutes', v.member, v.minutes) }),
})

export async function correct(items: readonly Correct[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Corrected>> {
  return calling('timesheet:entry:correct', items, deps, o, (i) => correcting(i, open))
}

// A member's month in a circle as its reader loads it, before the write's
// transaction, none where there is none or they cannot read it, refused as
// `ready` does.
const period = (input: Period, open: Open, ready: (m: Month | undefined) => void) => async (db: Db): Promise<Evolved> => {
  const s = await open(db).month(input)
  ready(s.months.get(key(input)))
  return s
}

// Evolves the month its reader loaded by the command's event, judged by
// the rules over what evolve leaves and the month's entries with time in
// them, as the write's transaction reads them, and appends it only where
// it is still as approved as it was loaded. It returns the month evolve
// left.
const moving = async (port: Timesheets, op: Command, input: Period, s: Evolved, judged: (m: Month, entries: number, by: By) => Record<string, unknown>) => {
  const by = await port.by()
  const entries = await port.entries(input)
  const next = evolve(s, happened(op, { member: input.member, month: input.month, circle: input.circle }, by))
  const m = next.months.get(key(input))!
  decided(op, { month: input.month, circle: input.circle, ...judged(m, entries, by) })
  await appended(port, next, s, null, `the member's ${input.month} in ${input.circle}`)
  return m
}

// Submits a member's month in a circle on the verdict date; submitting
// again keeps the first day, and an approved month is refused before
// evolve in `timesheet.stays_approved`' words. `timesheet.submits` checks
// again it has time of that circle in it, and core's guard on its power
// judges whose month it is; their month of another circle stays as it
// stands. A graft that submits it
// under a write of its own runs this.
export const submitting = (input: Period, open: Open): Write<Submitted, Evolved> => ({
  op: 'timesheet:period:submit' satisfies Command,
  request: input,
  load: period(input, open, (m) => approved(m)),
  state: async (tx, _, s) => {
    const m = await moving(open(tx), 'timesheet:period:submit', input, s, (m, entries, by) => ({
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
const approving = (input: Period, open: Open): Write<Approved, Evolved> => ({
  op: 'timesheet:period:approve' satisfies Command,
  request: input,
  load: period(input, open, (m) => {
    if (!m) {
      const { reason, fix } = words(sheeted, { month: input.month, circle: input.circle })
      throw refusal(reason, fix)
    }
    approved(m)
    if (!m.submitted) {
      throw refusal(`the member's ${m.month} in ${m.circle} is not submitted`)
    }
  }),
  state: async (tx, _, s) => {
    const m = await moving(open(tx), 'timesheet:period:approve', input, s, (m, _, by) => ({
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
