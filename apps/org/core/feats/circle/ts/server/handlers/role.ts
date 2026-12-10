import type { Outcome } from '@cella/org-actions'
import { write, type Deps, type Write } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Duties, Make, Remade, Remake } from '../../shared/models/circle.ts'
import type { Open } from '../ports/index.ts'

type Action = keyof typeof actions
type Out<O extends Action, T> = Promise<Outcome<(typeof actions)[O], T>>

// A write named for its verb in -ing, as `amending`, is the write itself,
// which a graft may extend in its transaction, as membership-motion keeps
// what a change its motion carried out replaced; the verb writes it.

// Makes a role in a circle, or a `*` role every working circle has,
// citing the motion that makes it: its id, which the motion's proposal
// took from its name (`circle.role_key`), its name, duty and cap, holding
// nothing until a motion grants it a mandate. An id a circle or a role
// has taken since is refused (`circle.free`), never swapped for another.
// Its entry carries all four.
export async function make(input: Make, deps: Deps, open: Open): Out<'circle:role:make', { role: string }> {
  return write(deps, {
    op: 'circle:role:make' satisfies Action,
    request: input,
    state: async (tx) => {
      await open(tx).make(input)
      return { role: input.id }
    },
    payload: (v) => ({ role: v.role, circle: input.circle, name: input.name, duty: input.duty, holders: input.holders, motion: input.motion }),
  })
}

const duties = ['name', 'duty', 'holders'] as const

// Amends a role, citing the motion that changes it: its name, its duty or
// its cap from the verdict date, a cap given as none lifting it; its id,
// its circle, its tenures and its mandates stay. Its entry carries each
// term it changed, a cap of none too, and what it was.
export function remaking(input: Remake, open: Open): Write<Remade> {
  const given: Duties = Object.fromEntries(
    duties.filter((t) => input[t] !== undefined && (input[t] !== null || t === 'holders')).map((t) => [t, input[t]]),
  )
  return {
    op: 'circle:role:amend' satisfies Action,
    request: input,
    state: async (tx) => ({ role: input.role, was: await open(tx).remake(input.role, given) }),
    payload: (v) => ({ role: v.role, ...given, was: v.was, motion: input.motion }),
  }
}

export async function remake(input: Remake, deps: Deps, open: Open): Out<'circle:role:amend', Remade> {
  return write(deps, remaking(input, open))
}
