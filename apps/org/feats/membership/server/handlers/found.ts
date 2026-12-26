import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import { evolve, founders } from '../../shared/models/evolve.ts'
import type { Found, Founded } from '../../shared/models/member.ts'
import type { Open } from '../ports/index.ts'

const op = 'membership:member:found' satisfies keyof typeof actions

// Membership's part of a coop's founding: its founders, each an active
// member since the verdict date, invited that day too, holding the shares
// the founding names. Load: the log's length, a log holding an entry
// refused, since a founding is its first; then each founder's membership
// on the write's transaction, one held already refused. Evolve: each
// founder invited from none, then admitted with their shares, as the
// entry will carry them. Append: each inserted. A founding naming no
// founder, a founder named twice and one holding no share are refused
// before anything is loaded. The founding's write runs its state and
// logs its payload inside its own, as an application runs the motion
// feat's proposal; settled as a write of its own, `membership.founds`
// refuses it, whatever the log holds.
export const founding = (input: Found, open: Open): Write<Founded> => ({
  op,
  request: input,
  state: async (tx) => {
    if (input.founders.length === 0) {
      throw refusal('a coop is founded by its founders, and this founding names none', 'Name each founder, with the shares they hold.')
    }
    for (const [i, f] of input.founders.entries()) {
      const first = input.founders.findIndex((o) => o.member === f.member)
      if (first !== i) {
        throw refusal(`founders ${first + 1} and ${i + 1} are one member, named twice`, 'Name each founder once.')
      }
      if (!Number.isInteger(f.shares) || f.shares < 1) {
        throw refusal(`founder ${i + 1} holds ${f.shares} shares, and a member holds at least one`, 'Found each member with their shares.')
      }
    }
    const members = open(tx)
    const logged = await members.logged()
    if (logged > 0) {
      throw refusal(`the founders' memberships come in with the founding, the log's first entry; the log holds ${logged} already`, 'Found the coop on an empty log.')
    }
    const by = await members.by()
    const written: Founded['founders'] = []
    for (const [i, f] of input.founders.entries()) {
      if (await members.load(f.member)) {
        throw refusal(`founder ${i + 1} holds a membership already, so no founding makes them a member`, 'Found the coop on an empty scope.')
      }
      const entry = { n: 0, op, actor: by.actor, date: by.today, payload: { founders: [f] }, v: {} }
      const [invited, admitted] = founders(entry)
      const next = evolve(evolve(null, invited), admitted)
      if (!(await members.append(next, null))) {
        throw refusal(`founder ${i + 1} holds a membership already, so no founding makes them a member`, 'Found the coop on an empty scope.')
      }
      written.push({ member: f.member, shares: next.shares, since: next.since ?? by.today })
    }
    return { founders: written }
  },
  payload: (v) => ({ founders: v.founders.map(({ member, shares }) => ({ member, shares })) }),
})

// Founds the founders' memberships, a call of one, all or nothing as its
// label declares: the founding is one.
export function found(items: readonly Found[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Founded>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => founding(i, open)))
}
