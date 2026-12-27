import { atomic, call, type Called, type Deps, type Write } from '@cella/org-db'
import { logging } from '@cella/org-timesheet/api'
import { actions, type Log, type Logged } from '@cella/org-timesheet/models'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import type { OpenBookings } from '../ports/index.ts'

export interface Booked extends Logged {
  project: string
}

// An entry a write logs, booked to a project in the same transaction
// under one verdict, the write's op: the timesheet feat's log here, a
// worker's by their employment in a graft above. Once the write has
// logged the entry, by the timesheet feat's own load, decide, evolve and
// append, it loads the entry's booking and the verdict date, reads the
// log as its domain event, `booked`, by the actor on the verdict date,
// evolves the booking by it and appends what evolve made (architecture/code.md,
// "Handlers"). The feat's guards and triggers judge the entry; the
// graft's trigger, that the project exists and is not archived, as the
// notary settles it, the authority, project-timesheet declaring no rules.
// It books only through the Bookings port, which `open` opens on the
// write's transaction; the api hands it the pg driver.
export const booking = (w: Write<Logged>, project: string, open: OpenBookings): Write<Booked> => ({
  op: w.op,
  request: { ...(w.request as object), project },
  state: async (tx, proof) => {
    const logged = await w.state(tx, proof)
    const bookings = open(tx)
    const { booked, by } = await bookings.load(logged.entry)
    const e = event({ n: 0, op: w.op, actor: by.actor, date: by.today, payload: { entry: logged.entry, project }, v: versions })
    if (!e) {
      throw new Error(`project-timesheet: ${w.op} books no entry; a booking wraps a log`)
    }
    const next = evolve(new Map(booked ? [[booked.entry, booked]] : []), e).get(logged.entry)!
    await bookings.append(next)
    return { ...logged, project: next.project }
  },
  payload: (v) => ({ ...w.payload(v), project: v.project }),
})

// Time logged against a project, by the log-time mandate: a call of the
// timesheet feat's log, each item's entry booked to its project, each
// item alone as the feat's label declares.
export async function book(items: readonly (Log & { project: string })[], deps: Deps, open: OpenBookings, o: { atomic?: boolean } = {}): Promise<Called<Booked>> {
  return call(
    deps,
    'timesheet:entry:log',
    atomic(actions['timesheet:entry:log'], o.atomic),
    items.map(({ project, ...entry }) => booking(logging(entry), project, open)),
  )
}
