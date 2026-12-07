import type { Outcome } from '@cella/org-actions'
import { personal, refusal, write, type Deps, type Write } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Approved, Correct, Corrected, Log, Logged, Period, Submitted } from '../../shared/models/timesheet.ts'
import type { Open } from '../ports/index.ts'

type Action = keyof typeof actions
type Out<O extends Action, T> = Promise<Outcome<(typeof actions)[O], T>>

// Each handler reaches the database only through the Timesheets port,
// which `open` opens on the write's transaction; the api hands it the pg
// driver.

// Logs an entry. The feat's trigger makes the member's period in the
// entry's circle if it is the month's first there, and refuses one into
// an approved period; `timesheet.logs` that it is the actor's own time,
// on a day that has come. A graft that files the entry under something of
// its own, as a project, runs this in its own write.
export const logging = (input: Log, open: Open): Write<Logged> => ({
  op: 'timesheet:entry:log' satisfies Action,
  request: input,
  state: async (tx) => {
    const { entry, circle } = await open(tx).log(input)
    return { entry, circle, member: input.member, day: input.day, minutes: input.minutes, billable: input.billable }
  },
  // The note is a work record, logged as written; the minutes are
  // personal, so the log keeps their commitment and the vault the minutes.
  payload: (v) => ({ ...v, note: input.note ?? '', minutes: personal('timesheet.entry.minutes', v.member, v.minutes) }),
})

export async function log(input: Log, deps: Deps, open: Open): Out<'timesheet:entry:log', Logged> {
  return write(deps, logging(input, open))
}

// Corrects an entry by lowering its time to the minutes given, to none
// where none was worked; a correction to more than it holds leaves it as
// it is. The feat's trigger refuses one into an approved period and any
// change but a lower time; `timesheet.corrects` that it is the actor's
// own entry. A graft that corrects it under a write of its own, as
// employment-timesheet does by the worker's employment, runs this. The
// payload names the entry's circle, read from it, which the guards read;
// a correction of no entry is refused in the words of its guard.
export const correcting = (input: Correct, open: Open): Write<Corrected> => ({
  op: 'timesheet:entry:correct' satisfies Action,
  request: input,
  state: async (tx) => {
    const corrected = await open(tx).correct(input)
    if (!corrected) {
      throw refusal(`no entry ${input.entry}`)
    }
    return { ...input, member: corrected.member, day: corrected.day, circle: corrected.circle }
  },
  // The minutes an entry is brought to are its member's, as logged.
  payload: (v) => ({ ...v, minutes: personal('timesheet.entry.minutes', v.member, v.minutes) }),
})

export async function correct(input: Correct, deps: Deps, open: Open): Out<'timesheet:entry:correct', Corrected> {
  return write(deps, correcting(input, open))
}

// Submits a member's month in a circle on the verdict date; submitting
// again keeps the first day. `timesheet.submits` checks it is the actor's
// own and has time of that circle in it; their month of another circle
// stays as it stands. A graft that submits it under a write of its own, as
// employment-timesheet does by the worker's employment, runs this.
export const submitting = (input: Period, open: Open): Write<Submitted> => ({
  op: 'timesheet:period:submit' satisfies Action,
  request: input,
  state: async (tx) => ({ ...input, submitted: await open(tx).submit(input) }),
  payload: (v) => ({ ...v }),
})

export async function submit(input: Period, deps: Deps, open: Open): Out<'timesheet:period:submit', Submitted> {
  return write(deps, submitting(input, open))
}

// Approves a member's submitted month in a circle on the verdict date,
// closing it to new entries of that circle: the update takes the period's
// row, so a log into it waits for the approval or is refused after it.
// The payload names the circle, whose scope the approve-time mandate must
// cover. `timesheet.approves` checks it was submitted, its month is over
// and the approver is not its member.
export async function approve(input: Period, deps: Deps, open: Open): Out<'timesheet:period:approve', Approved> {
  return write(deps, {
    op: 'timesheet:period:approve' satisfies Action,
    request: input,
    state: async (tx) => ({ ...input, approved: await open(tx).approve(input, deps.actor) }),
    payload: (v) => ({ ...v }),
  })
}
