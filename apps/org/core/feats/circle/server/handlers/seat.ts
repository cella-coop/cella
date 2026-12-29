import { refusal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import type { actions } from '../../shared/models/commands.ts'
import { evolve } from '../../shared/models/evolve.ts'
import type { Add, Added, HeldSeat, Join, Part, Remove, Removed, RoleSeat } from '../../shared/models/seat.ts'
import type { Named, Open } from '../ports/index.ts'
import { calling } from './circle.ts'
import { appending } from './evolving.ts'

type Command = keyof typeof actions
type Asked = { atomic?: boolean }

// Each seat's write loads the seat it names, or reserves a new one's id
// from the seats' sequence, evolves it by the command's event, judges it
// and appends it (`appending`): a seat added from the verdict date, a
// running one ended on it. A role's cap is its guard's alone
// (`circle.capped`), which judges a tenure as the append inserts it.

// What a seat's entry carries of the record its tenure is held for and
// the motion it cites: each where it names one.
const cited = (named: Named, motion: string | null) => ({ ...(named.held ? { held: named.held } : {}), ...(motion === null ? {} : { motion }) })

// Adds a seat from the verdict date, by the id its load reserved, its
// entry's payload the command's with that id.
async function added(tx: Db, open: Open, op: Command, named: Named, motion: string | null): Promise<Added> {
  const port = open(tx)
  const { held, seat, by } = await port.seats(named, true)
  const payload = named.member === null
    ? { seat, circle: named.circle, role: named.role, ...cited(named, motion) }
    : { seat, circle: named.circle, member: named.member, role: named.role, ...cited(named, motion) }
  await appending(port, op, payload, held, by, `seat ${seat}`)
  return { seat: Number(seat), since: by.today }
}

// Ends the oldest seat running under the names given on the verdict
// date, a seat of none where none runs, which ends nothing.
async function ended(tx: Db, open: Open, op: Command, named: Named, motion: string | null): Promise<Removed> {
  const port = open(tx)
  const { held, by } = await port.seats(named, false)
  const seat = [...held.members.keys(), ...held.tenures.keys()].sort((a, b) => a - b)[0] ?? 0
  if (!seat) {
    return { seat: 0, until: '' }
  }
  const payload = named.member === null
    ? { seat, circle: named.circle, role: named.role, ...cited(named, motion) }
    : { seat, circle: named.circle, member: named.member, role: named.role, ...cited(named, motion) }
  await appending(port, op, payload, held, by, `seat ${seat}`)
  return { seat, until: by.today }
}

// Seats a person in a circle from the verdict date: a tenure of the role
// it names, or a membership of the circle where it names none. A graft
// that seats as part of another write, as the close of a motion that
// admits, runs this inside that write's transaction, its entry the
// graft's.
export async function seating(tx: Db, input: Add, open: Open): Promise<Added> {
  return added(tx, open, 'circle:seat:add', { circle: input.circle, member: input.member, role: input.role || null }, input.motion)
}

// Core's published tenure write: seats a person in a role for the record
// it is held for, from the verdict date, inside the write of the slice
// whose role it is, its entry that slice's and judged under its command's
// power; and ends the tenure so held, on the verdict date. No motion is
// cited, so no command of circle's carries it.
export async function seatingHeld(tx: Db, input: HeldSeat, open: Open): Promise<Added> {
  return added(tx, open, 'circle:seat:add', { circle: input.circle, member: input.member, role: input.role, held: input.held }, null)
}

export async function unseatingHeld(tx: Db, input: HeldSeat, open: Open): Promise<Removed> {
  return ended(tx, open, 'circle:seat:remove', { circle: input.circle, member: input.member, role: input.role, held: input.held }, null)
}

// Core's published circle membership write: makes a person a member of a
// circle from the verdict date, a plain member with no role, inside the write of the
// slice that makes them one, its entry that slice's and judged under its
// command's power, as an admission makes the admitted a member of the
// root circle. No motion is cited, so no command of circle's carries it.
export async function joining(tx: Db, input: Join, open: Open): Promise<Added> {
  return added(tx, open, 'circle:seat:add', { circle: input.circle, member: input.member, role: null }, null)
}

// Core's published write that ends a circle membership on a day: the
// plain circle membership `joining` made, by its seat id, ending on the day
// named inside the write of the slice that made it, its entry that
// slice's and judged under its command's power, as a worker's leaving ends
// their working circle's on the day after their last. One that ends on
// that day or sooner already, or that is none, it leaves as it is,
// ending nothing: `seat` 0. No motion is cited, so no command of circle's
// carries it.
export async function parting(tx: Db, input: Part, open: Open): Promise<Removed> {
  const port = open(tx)
  const { held } = await port.member(input.seat)
  const m = held.members.get(input.seat)
  if (!m || (m.until !== null && m.until <= input.until)) {
    return { seat: 0, until: '' }
  }
  if (m.since !== null && m.since >= input.until) {
    throw refusal(`the circle membership began on ${m.since}, so cannot end on ${input.until}`, 'End it on a day after it began.')
  }
  const next = evolve(held, { type: 'unseated', n: 0, seat: input.seat, role: null, day: input.until })
  if (!(await port.append(next, held))) {
    throw refusal(`seat ${input.seat} moved on since it was read`, 'Write it again over what it is now.')
  }
  return { seat: input.seat, until: input.until }
}

// The seat as a write of its own, ordered and decided: the guards on the
// op check that the motion it cites carried and that it gives this
// seat.
const adding = (input: Add, open: Open): Write<Added> => ({
  op: 'circle:seat:add' satisfies Command,
  request: input,
  state: (tx) => seating(tx, input, open),
  payload: (v) => ({ seat: v.seat, circle: input.circle, member: input.member, role: input.role, motion: input.motion }),
})

// Seats a person an item, a call of them (architecture/record-changes.md, "Plural
// calls").
export function addSeat(items: readonly Add[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Added>> {
  return calling('circle:seat:add', items.map((i) => adding(i, open)), deps, o)
}

// Ends a person's tenure of a role in a circle, or their membership of it
// where it names no role, on the verdict date, citing the motion that
// ends it.
const removing = (input: Remove, open: Open): Write<Removed> => ({
  op: 'circle:seat:remove' satisfies Command,
  request: input,
  state: (tx) => ended(tx, open, 'circle:seat:remove', { circle: input.circle, member: input.member, role: input.role || null }, input.motion),
  payload: (v) => ({ seat: v.seat, circle: input.circle, member: input.member, role: input.role, motion: input.motion }),
})

// Ends a person's seat an item, a call of them.
export function removeSeat(items: readonly Remove[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Removed>> {
  return calling('circle:seat:remove', items.map((i) => removing(i, open)), deps, o)
}

// Seats a role in another circle from the verdict date: a membership of
// the circle whose member is the role, so whoever holds it sits there for
// the days their tenure runs. Ordered and decided: the guards on the op
// check that the motion it cites carried and that it seats this role
// here.
const roleSeating = (input: RoleSeat, open: Open): Write<Added> => ({
  op: 'circle:role:seat' satisfies Command,
  request: input,
  state: (tx) => added(tx, open, 'circle:role:seat', { circle: input.circle, member: null, role: input.role }, input.motion),
  payload: (v) => ({ seat: v.seat, circle: input.circle, role: input.role, motion: input.motion }),
})

// Seats a role an item, a call of them.
export function seatRole(items: readonly RoleSeat[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Added>> {
  return calling('circle:role:seat', items.map((i) => roleSeating(i, open)), deps, o)
}

// Ends a role's seat in a circle on the verdict date, citing the motion
// that ends it; every tenure of the role stands.
const roleUnseating = (input: RoleSeat, open: Open): Write<Removed> => ({
  op: 'circle:role:unseat' satisfies Command,
  request: input,
  state: (tx) => ended(tx, open, 'circle:role:unseat', { circle: input.circle, member: null, role: input.role }, input.motion),
  payload: (v) => ({ seat: v.seat, circle: input.circle, role: input.role, motion: input.motion }),
})

// Ends a role's seat an item, a call of them.
export function unseatRole(items: readonly RoleSeat[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Removed>> {
  return calling('circle:role:unseat', items.map((i) => roleUnseating(i, open)), deps, o)
}
