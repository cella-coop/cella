import type { Moves } from '@cella/org-models'
import { refusal, type Db } from '@cella/org-db'
import type { actions } from '../../shared/models/commands.ts'
import { event, evolve, versions, type Evolved } from '../../shared/models/evolve.ts'
import { status } from '../../shared/models/status.ts'
import type { By, Members, Open } from '../ports/index.ts'

type Command = keyof typeof actions

// What membership's handlers share: each makes or moves a membership by a
// load, an evolve and an append (architecture/code.md, "Handlers"), a move
// loading as its reader, and the guards still judge the write as the
// notary settles it, the authority.

// The command read as the domain event its entry will be, by the actor
// on the verdict date.
export const happened = (op: Command, payload: { member: string } & Record<string, unknown>, by: By) =>
  event({ n: 0, op, actor: by.actor, date: by.today, payload, v: versions })!

// A refusal naming no one, as the lifecycle trigger's do: a carried write
// refused is forgone in the log with its reason.
export const stale = () => refusal('the membership moved on since it was read')

// The day a membership stands in its status since, as the lifecycle's
// trigger names it.
const since = (s: Evolved) =>
  ({ suspended: s.suspended, exited: s.exited, active: s.since, invited: s.invited })[s.status]

// A membership as its reader loads it, before the write's transaction:
// one no one holds, or one they cannot read, refused by `none`, the same
// words either way, so a refusal never tells that a membership exists.
// A graft running a move inside its own write's transaction loads on it.
export const loading = (member: string, open: Open, none: () => Error) => async (db: Db): Promise<Evolved> => {
  const s = await open(db).load(member)
  if (!s) {
    throw none()
  }
  return s
}

// Moves the membership the command names along its lifecycle, from `s`,
// as it was loaded: refuses a move its lifecycle does not make from the
// status loaded, in the trigger's words, evolves it by the command's
// event and appends what evolve left only where it is still as loaded,
// its version, so a load another write moved past is refused as stale.
// It returns what evolve left.
export async function moving(port: Members, op: Command, payload: { member: string } & Record<string, unknown>, s: Evolved): Promise<Evolved> {
  const by = await port.by()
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
