import type { Called, Deps, Write } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Duties, Make, Remade, Remake } from '../../shared/models/circle.ts'
import type { Open } from '../ports/index.ts'
import { calling } from './circle.ts'

type Action = keyof typeof actions
type Asked = { atomic?: boolean }

// A write named for its verb in -ing, as `amending`, is the write itself,
// which a graft may extend in its transaction, as membership-motion keeps
// what a change its motion carried out replaced; the verb writes it, a
// call of items (architecture.md, "Plural calls").

// Makes a role in a circle, or a `*` role every working circle has,
// citing the motion that makes it: its id, which the motion's proposal
// took from its name (`circle.role_key`), its name, duty and cap, holding
// nothing until a motion grants it a mandate. An id a circle or a role
// has taken since is refused (`circle.free`), never swapped for another.
// Its entry carries all four.
const making = (input: Make, open: Open): Write<{ role: string }> => ({
  op: 'circle:role:make' satisfies Action,
  request: input,
  state: async (tx) => {
    await open(tx).make(input)
    return { role: input.id }
  },
  payload: (v) => ({ role: v.role, circle: input.circle, name: input.name, duty: input.duty, holders: input.holders, motion: input.motion }),
})

// Makes a role an item, a call of them.
export function makeRole(items: readonly Make[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<{ role: string }>> {
  return calling('circle:role:make', items.map((i) => making(i, open)), deps, o)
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

// Amends a role an item, a call of them.
export function amendRole(items: readonly Remake[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Remade>> {
  return calling('circle:role:amend', items.map((i) => remaking(i, open)), deps, o)
}
