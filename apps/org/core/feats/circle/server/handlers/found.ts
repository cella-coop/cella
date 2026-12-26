import { refusal, type Called, type Deps, type Write } from '@cella/org-db'
import type { actions } from '../../shared/models/commands.ts'
import type { Found, Founded } from '../../shared/models/circle.ts'
import { beside, evolve } from '../../shared/models/evolve.ts'
import type { Open } from '../ports/index.ts'
import { calling } from './circle.ts'
import { appending } from './evolving.ts'

type Asked = { atomic?: boolean }

const op = 'circle:circle:found' satisfies keyof typeof actions

// Circle's part of a coop's founding: its root, the one assembly, by the
// id and display name its founders set, its purpose and the procedure it
// decides by, and each founder seated in it as a member from the verdict
// date; and, where the template its founding motion started from makes
// them, each circle made beside the root with the founders seated in it,
// and the feats the coop installs. Load: the log's length, a log holding
// an entry refused, since a founding is its first; then the root and each
// circle beside it under its lock, a circle there already refused, a seat's
// id for each founder seated from the seats' sequence, a founder named
// twice, a root with none and a circle seating someone no founder
// refused; and the feats the installs name, refused where an install by
// motion on a coop that has none would be (`circle.install_flaw`).
// Evolve: the root made from none, its seats with it, as the entry will
// carry them under `root`, then each circle and its seats under
// `circles`, and the installs under `installs` (`beside`). Append: each
// inserted. It issues no circle a copy of the default bundle, which a
// creation issues: the bundle is a policy, and the founding's first
// policies come with its motion. The founding's write runs its state and
// logs its payload inside its own, as an application runs the motion
// feat's proposal; settled as a write of its own, `circle.roots` refuses
// it, whatever the log holds.
export const founding = (input: Found, open: Open): Write<Founded> => {
  const payload = (v: Pick<Founded, 'seats' | 'circles' | 'installs'>) => ({
    root: { circle: input.circle, name: input.name, purpose: input.purpose, procedure: input.procedure, seats: v.seats },
    ...(v.circles.length > 0 ? { circles: v.circles } : {}),
    ...(v.installs.length > 0 ? { installs: v.installs } : {}),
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
      const others = input.circles ?? []
      const ids = [input.circle, ...others.map((c) => c.circle)]
      for (const [i, id] of ids.entries()) {
        if (ids.indexOf(id) !== i) {
          throw refusal(`the founding makes the circle ${id} twice`, 'Make each circle once, by an id of its own.')
        }
      }
      for (const c of others) {
        const stranger = c.seated.find((m) => !input.founders.includes(m))
        if (stranger !== undefined) {
          throw refusal(`the founding seats someone in ${c.circle} who is no founder`, `Seat only founders in ${c.circle}; seat others by a motion after the founding.`)
        }
      }
      const { held, by } = await port.circle(input.circle, true)
      if (held.circles.has(input.circle)) {
        throw refusal(`a circle ${input.circle} is there already, so no founding makes it the root`, 'Found the coop on an empty scope.')
      }
      for (const c of others) {
        if ((await port.circle(c.circle, true)).held.circles.has(c.circle)) {
          throw refusal(`a circle ${c.circle} is there already, so no founding makes it`, 'Found the coop on an empty scope.')
        }
      }
      const names = (input.installs ?? []).join(', ')
      let installs: string[] = []
      if (names !== '') {
        const flaw = await port.uninstalled(names)
        if (flaw) {
          throw refusal(`the founding cannot install ${names}: ${flaw}`, 'Strike the install from the founding motion, or install it by a motion after the founding.')
        }
        installs = (await port.installs(names)).named
      }
      const seated = async (circle: string, members: string[]) => {
        const seats: Founded['seats'] = []
        for (const member of members) {
          const { seat } = await port.seats({ circle, member, role: null }, true)
          seats.push({ seat: Number(seat), member })
        }
        return seats
      }
      const seats = await seated(input.circle, input.founders)
      const circles: Founded['circles'] = []
      for (const c of others) {
        circles.push({ circle: c.circle, name: c.name, purpose: c.purpose, seats: await seated(c.circle, c.seated) })
      }
      const v = { seats, circles, installs }
      const rooted = await appending(port, op, payload(v), held, by, `the root ${input.circle}`)
      const made = beside({ n: 0, op, actor: by.actor, date: by.today, payload: payload(v), v: {} }).reduce(evolve, rooted)
      if (made !== rooted && !(await port.append(made, rooted))) {
        throw refusal(`the circles beside ${input.circle} moved on since they were read`, 'Found the coop again on an empty scope.')
      }
      return { circle: input.circle, ...v, since: by.today }
    },
    payload,
  }
}

// Founds the root, a call of one, all or nothing as its label declares:
// the founding is one.
export function found(items: readonly Found[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Founded>> {
  return calling(op, items.map((i) => founding(i, open)), deps, o)
}
