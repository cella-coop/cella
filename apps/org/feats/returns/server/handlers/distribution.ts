import { refusal, type Db } from '@cella/org-db'
import { day, decide, words } from '@cella/org-models'
import type { actions } from '../../shared/models/commands.ts'
import { event, evolve, shareKey, versions, type Evolved, type Yearly } from '../../shared/models/evolve.ts'
import { held as there, rules, type Distributing } from '../../shared/models/rules.ts'
import type { By, Loaded, Open, Returns } from '../ports/index.ts'

type Command = keyof typeof actions

// A distribution's draft, approval and distribution each load, decide,
// evolve and append (architecture/code.md, "Handlers"), as payslip's run
// does; the guards and the triggers still judge the write as the notary
// settles it, the authority.

// A distribution approved or distributed, refused at the load in
// `returns.stays_approved`'s words, before evolve's step would throw.
export const stays = (d: Yearly): void => {
  if (d.distributed) {
    throw refusal(`the ${d.year} surplus was distributed on ${d.distributed}`)
  }
  if (d.approved) {
    throw refusal(`the ${d.year} surplus was approved on ${d.approved}`)
  }
}

// The distribution an approval or a distribution names, with its shares,
// as its reader loads it, before the write's transaction: one not there,
// or one they cannot read, refused in its guards' words, the same for
// both, so a refusal never tells that a distribution exists.
export const loading = (id: string, open: Open) => async (db: Db): Promise<Loaded> => {
  const held = await open(db).load({ id })
  if (!held) {
    const { reason, fix } = words(there, { named: id })
    throw refusal(reason, fix)
  }
  return held
}

// What returns' rules judge of a distribution as evolve leaves it, by the
// actor on the verdict date: the surplus the payload names, a draft's
// alone; what only SQL's rules read, none.
const judged = (d: Yearly, amount: number | null, by: By): Distributing => ({
  named: d.id,
  year: d.year,
  id: d.id,
  approved: d.approved === null ? null : day(d.approved),
  distributed: d.distributed === null ? null : day(d.distributed),
  end: day(`${d.year + 1}-01-01`),
  surplus: d.surplus,
  amount,
  today: day(by.today),
  percents: null,
  shared: null,
  off: null,
})

// The command read as the domain event its entry will be, by the actor
// on the verdict date, evolved on the distribution loaded, none for a
// first draft, and decided by returns' rules over what evolve leaves, so
// a write they refuse is refused before anything is written, in the
// rule's words. Its currency is the one the payload names, else `base`.
export function decided(op: Command, s: Evolved, payload: Record<string, unknown>, id: string, base: string, by: By): Evolved {
  const e = event({ n: 0, op, actor: by.actor, date: by.today, payload, v: versions }, base)
  if (!e) {
    throw new Error(`returns: ${op} is no event of a distribution`)
  }
  const after = evolve(s, e)
  const d = after.distributions.get(id)!
  const state = judged(d, typeof payload.surplus === 'number' ? payload.surplus : null, by)
  const refused = decide(rules, op, state)
  if (refused) {
    const { reason, fix } = words(refused, state)
    throw refusal(reason, fix)
  }
  return after
}

// The state a distribution's write evolves from: the one loaded with its
// shares, which a draft replaces and an approval and a distribution leave
// as they are; its parts left out.
export const holding = (held: Loaded | null): Evolved => ({
  terms: new Map(),
  distributions: new Map(held ? [[held.distribution.id, held.distribution]] : []),
  shares: new Map((held?.shares ?? []).map((s) => [shareKey(s.distribution, s.kind), s])),
  parts: new Map(),
})

// Appends what evolve left of the distribution only where it is still as
// loaded, its version: its approval, its distribution, its surplus and
// its shares. Returns its owning circle; refused where any moved on since
// the load.
export async function appended(port: Returns, next: Evolved, id: string, from: Loaded | null, drafted: boolean): Promise<string> {
  const shares = drafted ? [...next.shares.values()].filter((s) => s.distribution === id) : null
  const circle = await port.append(next.distributions.get(id)!, from, shares)
  if (circle === null) {
    throw refusal(`${id} moved on since it was read`)
  }
  return circle
}
