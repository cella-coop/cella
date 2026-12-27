import { refusal } from '@cella/org-db'
import { decide, words } from '@cella/org-models'
import type { actions } from '../../shared/models/commands.ts'
import { event, evolve, versions, type Evolved } from '../../shared/models/evolve.ts'
import { rules } from '../../shared/models/rules.ts'
import type { By, Circles } from '../ports/index.ts'

type Command = keyof typeof actions

// Each of circle's writes is a load, a decide, an evolve and an append
// (architecture/code.md, "Handlers"): the handler loads what the command
// names through the port, and this reads the command as the domain event
// its entry will be, by the actor on the verdict date, evolves what was
// loaded by it, judges it by circle's rules, on the payload and what
// `judged` reads of the state evolve leaves, or of the state loaded where
// evolve refuses the event, and appends it only where what was loaded is
// still so. A rule's refusal comes before evolve's, in its words filled
// from that state, as its guard says them. The guards still
// judge the write as the notary settles it, the authority, a role's cap
// and the rules over several records among them.
export async function appending(
  port: Circles,
  op: Command,
  payload: Record<string, unknown>,
  held: Evolved,
  by: By,
  what: string,
  judged: (s: Evolved) => Record<string, unknown> = () => ({}),
): Promise<Evolved> {
  const happened = event({ n: 0, op, actor: by.actor, date: by.today, payload, v: versions })
  if (!happened) {
    throw new Error(`circle: ${op} is no event of circle's`)
  }
  let next: Evolved | null = null
  let wrong = ''
  try {
    next = evolve(held, happened)
  } catch (e) {
    wrong = (e as Error).message
  }
  const state = { ...payload, ...judged(next ?? held), actor: by.actor, today: by.today }
  const refused = decide(rules, op, state)
  if (refused) {
    const { reason, fix } = words(refused, state)
    throw refusal(reason, fix)
  }
  if (!next) {
    throw refusal(wrong)
  }
  if (!(await port.append(next, held))) {
    throw refusal(`${what} moved on since it was read`, 'Write it again over what it is now.')
  }
  return next
}

// The JSON type of a payload's value, as a guard reads it by
// `jsonb_typeof`: null where it is none.
export const typed = (v: unknown): string | null =>
  v === undefined ? null : v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'object' ? 'object' : typeof v
