import type { Called, Db, Deps, Write } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Add, Added, Remove, Removed, RoleSeat } from '../../shared/models/seat.ts'
import type { Open } from '../ports/index.ts'
import { calling } from './circle.ts'

type Action = keyof typeof actions
type Asked = { atomic?: boolean }

// Seats a person in a circle from the verdict date: a tenure of the role
// it names, or a membership of the circle where it names none. A graft
// that seats as part of another write, as the close of a motion that
// admits, runs this inside that write's transaction.
export async function seating(tx: Db, input: Add, open: Open): Promise<Added> {
  return open(tx).seat(input)
}

// The seat as a write of its own, ordered and decided: the guards on the
// op check that the motion it cites carried and that it gives this
// seat.
const adding = (input: Add, open: Open): Write<Added> => ({
  op: 'circle:seat:add' satisfies Action,
  request: input,
  state: (tx) => seating(tx, input, open),
  payload: (v) => ({ seat: v.seat, circle: input.circle, member: input.member, role: input.role, motion: input.motion }),
})

// Seats a person an item, a call of them (architecture.md, "Plural
// calls").
export function addSeat(items: readonly Add[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Added>> {
  return calling('circle:seat:add', items.map((i) => adding(i, open)), deps, o)
}

// Ends a person's tenure of a role in a circle, or their membership of it
// where it names no role, on the verdict date, citing the motion that
// ends it.
const removing = (input: Remove, open: Open): Write<Removed> => ({
  op: 'circle:seat:remove' satisfies Action,
  request: input,
  state: (tx) => open(tx).unseat(input),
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
  op: 'circle:role:seat' satisfies Action,
  request: input,
  state: (tx) => open(tx).seatRole(input),
  payload: (v) => ({ seat: v.seat, circle: input.circle, role: input.role, motion: input.motion }),
})

// Seats a role an item, a call of them.
export function seatRole(items: readonly RoleSeat[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Added>> {
  return calling('circle:role:seat', items.map((i) => roleSeating(i, open)), deps, o)
}

// Ends a role's seat in a circle on the verdict date, citing the motion
// that ends it; every tenure of the role stands.
const roleUnseating = (input: RoleSeat, open: Open): Write<Removed> => ({
  op: 'circle:role:unseat' satisfies Action,
  request: input,
  state: (tx) => open(tx).unseatRole(input),
  payload: (v) => ({ seat: v.seat, circle: input.circle, role: input.role, motion: input.motion }),
})

// Ends a role's seat an item, a call of them.
export function unseatRole(items: readonly RoleSeat[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Removed>> {
  return calling('circle:role:unseat', items.map((i) => roleUnseating(i, open)), deps, o)
}
