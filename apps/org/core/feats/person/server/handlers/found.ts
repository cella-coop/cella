import { atomic, call, personal, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { Found, Founded } from '../../shared/models/person.ts'
import type { Open } from '../ports/index.ts'
import { algorithm, evolved, keyed, pending, short } from './evolved.ts'

const op = 'person:person:found' satisfies keyof typeof actions

// Person's part of a coop's founding: its founders as persons, each with
// the one device they sign with, enrolled on the verdict date by no
// device. Load: the log's length, a log holding an entry refused, since a
// founding is its first; then each founder's person and device on the
// write's transaction, an address or a key named twice, or held already,
// refused. Evolve: each founder entered from none by their name, then
// their device enrolled, as the entry will carry them. Append: each
// inserted. The founding's write runs its state and logs its payload
// inside its own, as an application runs the motion feat's proposal;
// settled as a write of its own, `person.founds` refuses it, whatever
// the log holds. Each name and label is the founder's own wording, personal data:
// the log commits to them.
export const founding = (input: Found, open: Open): Write<Founded> => ({
  op,
  request: input,
  state: async (tx) => {
    const people = open(tx)
    const logged = await people.logged()
    if (logged > 0) {
      throw refusal(`the founders come in with the founding, the log's first entry; the log holds ${logged} already`, 'Found the coop on an empty log.')
    }
    if (input.founders.length === 0) {
      throw refusal('a coop is founded by its founders, and this founding names none', 'Name each founder, with the device they sign with.')
    }
    const today = await people.today()
    const founders = input.founders.map((f) => {
      const alg = algorithm(f.alg)
      return { ...f, alg, key: keyed(f.key, alg) }
    })
    for (const [i, f] of founders.entries()) {
      const first = founders.findIndex((o) => o.address === f.address)
      if (first !== i) {
        throw refusal(`founders ${first + 1} and ${i + 1} are one person, named twice`, 'Name each founder once.')
      }
      if (founders.findIndex((o) => o.key === f.key) !== i) {
        throw refusal(`the device ${short(f.key)} is named for two founders`, 'Name each founder with a device of their own.')
      }
    }
    const written: Founded['founders'] = []
    for (const [i, f] of founders.entries()) {
      const held = await people.load({ person: f.address, devices: [f.key] })
      if (held.people.has(f.address)) {
        throw refusal(`founder ${i + 1} is a person of the scope already, so no founding brings them in`, 'Found the coop on an empty scope.')
      }
      const payload = { founders: [{ address: f.address, name: pending(f.name), key: f.key, alg: f.alg, label: pending(f.label) }] }
      const next = evolved(held, { op, actor: '', date: today, payload })
      if (!(await people.enter(next.people.get(f.address)!, { address: f.address, name: f.name }))) {
        throw refusal(`founder ${i + 1} is a person of the scope already, so no founding brings them in`, 'Found the coop on an empty scope.')
      }
      const device = next.devices.get(f.key)!
      if (!(await people.enrol(device, f.label))) {
        throw refusal(`the device ${short(f.key)} is enrolled already`, 'Name each founder with a device of their own.')
      }
      written.push({ address: f.address, key: f.key, alg: f.alg, enrolled: device.enrolled })
    }
    return { founders: written }
  },
  payload: (v) => ({
    founders: v.founders.map((w) => {
      const f = input.founders.find((o) => o.address === w.address)!
      return {
        address: w.address,
        name: personal('person.person.name', w.address, f.name),
        key: w.key,
        alg: w.alg,
        label: personal('person.device.label', w.address, f.label),
      }
    }),
  }),
})

// Founds the founders, a call of them all or nothing, as its label
// declares: the founding is one.
export function found(items: readonly Found[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Founded>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => founding(i, open)))
}
