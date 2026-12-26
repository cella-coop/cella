import { refusal, type Called, type Deps, type Write } from '@cella/org-db'
import type { actions } from '../../shared/models/commands.ts'
import type { Found, Founded } from '../../shared/models/circle.ts'
import type { Open } from '../ports/index.ts'
import { calling } from './circle.ts'
import { appending } from './evolving.ts'

type Asked = { atomic?: boolean }

const op = 'circle:circle:found' satisfies keyof typeof actions

// Circle's part of a coop's founding: its root, the one assembly, by the
// id and display name its founders set, its purpose and the procedure it
// decides by, and each founder seated in it as a member from the verdict
// date. Load: the log's length, a log holding an entry refused, since a
// founding is its first; then the root under its lock, a circle there
// already refused, and a seat's id for each founder from the seats'
// sequence, a founder named twice and a root with none refused. Evolve:
// the root made from none, its seats with it, as the entry will carry
// them under `root`. Append: each inserted. It issues the root no copy of
// the default bundle, which a creation issues: the bundle is a policy,
// and the founding's first policies come with its motion. The founding's
// write runs its state and logs its payload inside its own, as an
// application runs the motion feat's proposal; settled as a write of its
// own, `circle.roots` refuses it, whatever the log holds.
export const founding = (input: Found, open: Open): Write<Founded> => {
  const root = (seats: Founded['seats']) => ({
    root: { circle: input.circle, name: input.name, purpose: input.purpose, procedure: input.procedure, seats },
  })
  return {
    op,
    request: input,
    state: async (tx) => {
      const port = open(tx)
      const logged = await port.logged()
      if (logged > 0) {
        throw refusal(`the root comes in with the founding, the log's first entry; the log holds ${logged} already`, 'Found the coop on an empty log.')
      }
      if (input.founders.length === 0) {
        throw refusal(`the root, ${input.circle}, is founded with its founders seated in it, and this founding names none`, 'Seat each founder in the root.')
      }
      for (const [i, member] of input.founders.entries()) {
        const first = input.founders.indexOf(member)
        if (first !== i) {
          throw refusal(`founders ${first + 1} and ${i + 1} are one person, named twice`, 'Name each founder once.')
        }
      }
      const { held, by } = await port.circle(input.circle, true)
      if (held.circles.has(input.circle)) {
        throw refusal(`a circle ${input.circle} is there already, so no founding makes it the root`, 'Found the coop on an empty scope.')
      }
      const seats: Founded['seats'] = []
      for (const member of input.founders) {
        const { seat } = await port.seats({ circle: input.circle, member, role: null }, true)
        seats.push({ seat: Number(seat), member })
      }
      await appending(port, op, root(seats), held, by, `the root ${input.circle}`)
      return { circle: input.circle, seats, since: by.today }
    },
    payload: (v) => root(v.seats),
  }
}

// Founds the root, a call of one, all or nothing as its label declares:
// the founding is one.
export function found(items: readonly Found[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Founded>> {
  return calling(op, items.map((i) => founding(i, open)), deps, o)
}
