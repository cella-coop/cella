import { refusal } from '@cella/org-db'
import { decide } from '@cella/org-models'
import type { actions } from '../../shared/models/actions.ts'
import { event, evolve, versions, type Evolved } from '../../shared/models/evolve.ts'
import { rules } from '../../shared/models/rules.ts'
import type { By, Circles } from '../ports/index.ts'

type Action = keyof typeof actions

// A role's and a seat's write is a load, a decide, an evolve and an
// append (architecture.md, "Handlers"): the handler loads what the
// command names through the port, and this reads the command as the
// domain event its entry will be, by the actor on the verdict date,
// evolves what was loaded by it, judges what evolve leaves by circle's
// rules and appends it only where what was loaded is still so. The
// guards still judge the write as the notary settles it, the authority,
// a role's cap among them.
export async function appending(
  port: Circles,
  op: Action,
  payload: Record<string, unknown>,
  held: Evolved,
  by: By,
  what: string,
): Promise<Evolved> {
  const happened = event({ n: 0, op, actor: by.actor, date: by.today, payload, v: versions })
  if (!happened) {
    throw new Error(`circle: ${op} is no event of circle's`)
  }
  let next: Evolved
  try {
    next = evolve(held, happened)
  } catch (e) {
    throw refusal((e as Error).message)
  }
  const refused = decide(rules, op, { ...payload, actor: by.actor, today: by.today })
  if (refused) {
    throw refusal(refused.refuse.reason, refused.refuse.fix)
  }
  if (!(await port.append(next, held))) {
    throw refusal(`${what} moved on since it was read`, 'Write it again over what it is now.')
  }
  return next
}
