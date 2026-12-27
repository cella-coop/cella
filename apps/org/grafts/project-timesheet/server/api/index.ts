// The graft's reads, its write, which is the timesheet feat's log with
// the entry booked to a project, and its slice, which the shell mounts.
import type { Analytics } from '@cella/org-analytics'
import { scoped } from '@cella/org-analytics/api'
import { plural, type Deps, type Slice, type Write } from '@cella/org-db'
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
// test call them by name and never see the port (architecture/package.md, "Ports
// and drivers, laid out"). Its write takes a list of entries, each booked to its
// project, and answers what applied and what was refused (architecture/record-changes.md,
// "Plural calls"), named as the timesheet feat's command it serves.
export const booking = (w: Write<Logged>, project: string) => books.booking(w, project, postgres)
export const logEntry = (items: (Log & { project: string })[], deps: Deps, o: { atomic?: boolean } = {}) => books.book(items, deps, postgres, o)

// Each entry's project; each project's time, what it spent of the
// budget, and logging time against it from its page, its form reading
// the timesheet feat's entry's fields, `forms.logged`, the project its
// page's. Its slice is a function of the shell's analytics port, which
// the registry calls with it: a project's burn is read through the port,
// as its page's reader reads it there.
export function slice(port: Analytics): Slice {
  return {
    name: 'project-timesheet',
    queries: contract,
    extends: {
      timesheets: {
        list: projectOf,
      },
      projects: {
        list: burns,
        item: async (db, project, actor) => (await time(scoped(port, db), db, [project], actor))[0],
        actions: {
          log: plural('timesheet:entry:log', (form, id, deps) => ({ ...forms.log(form, deps.actor), project: id ?? '' }), logEntry, forms.logged),
        },
      },
    },
  }
}
