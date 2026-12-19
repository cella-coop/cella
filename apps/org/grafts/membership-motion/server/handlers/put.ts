import type { Refused, Settled } from '@cella/org-commands'
import type { Deps } from '@cella/org-db'
import { propose } from './propose.ts'
import type { Proposed } from '@cella/org-motion/models'
import type { Asking } from '../../shared/models/asking.ts'
import type { Open } from '../ports/index.ts'

// An argument the page gave, or none.
const text = (v: string | number | undefined) => (v === undefined ? null : String(v))

// Puts what a member's or a circle's page proposes to the circle that
// decides it, by the procedure its requirements fix: a membership to
// the assembly; a seat to another circle holding `seat-member`, or to the
// assembly (`motion.decider`). The title says what is decided; the guards on the proposal check
// the action and that circle's say over it. Admitting, suspending,
// reinstating or ending a membership, and giving or ending a seat, elect or remove a
// person, so they go to a secret ballot, as coops commonly do.
export async function put(input: Asking, deps: Deps, open: Open): Promise<Settled<Proposed> | Refused> {
  const circle = input.kind === 'seat' || input.kind === 'unseat' ? String(input.args.circle) : null
  const found = await open(deps.db).deciding(circle, text(input.args.member), text(input.args.role))
  if (!found) {
    throw new Error('no circle decides this: the coop has no assembly')
  }
  const who = found.member ?? String(input.args.member)
  const as = found.role ? ` as ${found.role}` : ''
  const titles: Record<Asking['kind'], string> = {
    admit: `Admit ${who} as a member`,
    suspend: `Suspend ${who}`,
    reinstate: `Reinstate ${who}`,
    exclude: `Exclude ${who}`,
    seat: `Seat ${who} in ${found.circle}${as}`,
    unseat: `End ${who}'s seat in ${found.circle}${as}`,
  }
  return propose(
    {
      circle: found.decider,
      title: titles[input.kind],
      ballot: 'secret',
      deadline: input.deadline,
      body: input.body,
      actions: [{ kind: input.kind, args: input.args }],
    },
    deps,
    open,
  )
}
