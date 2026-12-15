import type { Moves } from '@cella/org-models'
import { refusal } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import { event, evolve, versions, type Evolved } from '../../shared/models/evolve.ts'
import { status } from '../../shared/models/status.ts'
import type { By, Members } from '../ports/index.ts'

type Action = keyof typeof actions

// What membership's handlers share: each makes or moves a membership by a
// load, an evolve and an append (architecture.md, "Handlers"), and the
// guards still judge the write as the notary settles it, the authority.

// The command read as the domain event its entry will be, by the actor
// on the verdict date.
export const happened = (op: Action, payload: { member: string } & Record<string, unknown>, by: By) =>
  event({ n: 0, op, actor: by.actor, date: by.today, payload, v: versions })!

// A refusal naming no one, as the lifecycle trigger's do: a carried write
// refused is forgone in the log with its reason.
export const stale = () => refusal('the membership moved on since it was read')

// The day a membership stands in its status since, as the lifecycle's
// trigger names it.
const since = (s: Evolved) =>
  ({ suspended: s.suspended, exited: s.exited, active: s.since, invited: s.invited })[s.status]

// Moves the membership the command names along its lifecycle: loads it,
// refuses a move its lifecycle does not make from the status loaded, in
// the trigger's words, evolves it by the command's event and appends
// what evolve left only where it is still as loaded. `none` is what a
// command naming no membership is refused by. It returns what evolve
// left.
export async function moving(
  port: Members,
  op: Action,
  payload: { member: string } & Record<string, unknown>,
  none: () => Error,
): Promise<Evolved> {
  const { member: s, by } = await port.load(payload.member)
  if (!s) {
    throw none()
  }
  const move = (status.moves as Moves)[op]
  if (!move.from.includes(s.status)) {
    const day = since(s)
    throw refusal(s.status === move.to ? `the member is ${s.status} already${day ? `, since ${day}` : ''}` : `the member is ${s.status}, and cannot become ${move.to}`)
  }
  const next = evolve(s, happened(op, payload, by))
  if (!(await port.append(next, s))) {
    throw stale()
  }
  return next
}
