// The graft's reads, its write, which is the timesheet feat's log with
// the entry booked to a project, and its slice, which the shell mounts.
import { action, type Deps, type Slice, type Write } from '@cella/org-db'
import { forms } from '@cella/org-timesheet/api'
import type { Log, Logged } from '@cella/org-timesheet/models'
import * as books from '../handlers/book.ts'
import { postgres } from '../drivers/pg/bookings.ts'
import { burns, projectOf, time } from '../drivers/pg/booking.ts'
import { contract } from './contract.ts'

export type { Booked } from '../handlers/book.ts'
export { burns, projectOf, time } from '../drivers/pg/booking.ts'
export { against } from '../drivers/pg/replay.ts'

// The graft's write and the booking it wraps around another's, each
// bound to the Bookings port's pg driver, so the shell, a graft and a
// test call them by name and never see the port (architecture.md, "Ports
// and drivers").
export const booking = (w: Write<Logged>, project: string) => books.booking(w, project, postgres)
export const book = (input: Log & { project: string }, deps: Deps) => books.book(input, deps, postgres)

// Each entry's project; each project's time, what it spent of the
// budget, and logging time against it from its page.
export const slice: Slice = {
  name: 'project-timesheet',
  queries: contract,
  extends: {
    timesheets: {
      list: projectOf,
    },
    projects: {
      list: burns,
      item: time,
      actions: {
        log: action('timesheet:entry:log', (form, id, deps) => ({ ...forms.log(form, deps.actor), project: id ?? '' }), book),
      },
    },
  },
}
