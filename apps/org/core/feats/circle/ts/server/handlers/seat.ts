import type { Outcome } from '@cella/org-actions'
import { write, type Db, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Add, Added, Remove, Removed, RoleSeat } from '../../shared/models/seat.ts'
import type { Open } from '../ports/index.ts'

type Action = keyof typeof actions
type Out<O extends Action, T> = Promise<Outcome<(typeof actions)[O], T>>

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
export async function add(input: Add, deps: Deps, open: Open): Out<'circle:seat:add', Added> {
  return write(deps, {
    op: 'circle:seat:add' satisfies Action,
    request: input,
    state: (tx) => seating(tx, input, open),
    payload: (v) => ({ seat: v.seat, circle: input.circle, member: input.member, role: input.role, motion: input.motion }),
  })
}

// Ends a person's tenure of a role in a circle, or their membership of it
// where it names no role, on the verdict date, citing the motion that
// ends it.
export async function remove(input: Remove, deps: Deps, open: Open): Out<'circle:seat:remove', Removed> {
  return write(deps, {
    op: 'circle:seat:remove' satisfies Action,
    request: input,
    state: (tx) => open(tx).unseat(input),
    payload: (v) => ({ seat: v.seat, circle: input.circle, member: input.member, role: input.role, motion: input.motion }),
  })
}

// Seats a role in another circle from the verdict date: a membership of
// the circle whose member is the role, so whoever holds it sits there for
// the days their tenure runs. Ordered and decided: the guards on the op
// check that the motion it cites carried and that it seats this role
// here.
export async function seatRole(input: RoleSeat, deps: Deps, open: Open): Out<'circle:role:seat', Added> {
  return write(deps, {
    op: 'circle:role:seat' satisfies Action,
    request: input,
    state: (tx) => open(tx).seatRole(input),
    payload: (v) => ({ seat: v.seat, circle: input.circle, role: input.role, motion: input.motion }),
  })
}

// Ends a role's seat in a circle on the verdict date, citing the motion
// that ends it; every tenure of the role stands.
export async function unseatRole(input: RoleSeat, deps: Deps, open: Open): Out<'circle:role:unseat', Removed> {
  return write(deps, {
    op: 'circle:role:unseat' satisfies Action,
    request: input,
    state: (tx) => open(tx).unseatRole(input),
    payload: (v) => ({ seat: v.seat, circle: input.circle, role: input.role, motion: input.motion }),
  })
}
