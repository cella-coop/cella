import { atomic, call, personal, type Called, type Deps, type Write } from '@cella/org-db'
import { day } from '@cella/org-models'
import { actions } from '../../shared/models/commands.ts'
import type { Enrol, Enrolled } from '../../shared/models/device.ts'
import type { Open } from '../ports/index.ts'
import { enrolledHere, forThemselves } from '../../shared/models/rules.ts'
import { algorithm, decided, evolved, keyed, pending, refusing, short } from './evolved.ts'

const op = 'person:device:enrol' satisfies keyof typeof actions

// Enrols a device under the person's address on the verdict date, naming
// the device that signed. Load: the device the key names, the one that
// signed and the verdict date. Decide: a device for another address
// refused in `person.enrols`' words, whatever mandate the actor holds,
// an enrolment naming no algorithm and a key that is not a key of the algorithm it names before anything is
// written, and a key enrolled already as the guard refuses it, but one the actor enrolled from this device today, a retry,
// which writes nothing and answers no day; the enrolment read as the event
// its entry will be, evolved and judged by person's rules. Append: the
// device inserted. The keyring checks that the signer is a current device
// of the actor as the notary settles it.
const enrolment = (input: Enrol, actor: string, open: Open): Write<Enrolled> => ({
  op,
  request: input,
  state: async (tx, proof) => {
    if (input.address !== actor) {
      throw refusing(forThemselves, { address: input.address, actor })
    }
    const alg = algorithm(input.alg)
    const key = keyed(input.key, alg)
    const by = String(proof.device ?? '').toLowerCase()
    const people = open(tx)
    const state = await people.load({ devices: [key, by] })
    const today = await people.today()
    const was = state.devices.get(key)
    if (was) {
      if (was.address === actor && was.enrolled_by === by && was.enrolled === today) {
        return { ...input, key, alg, by, enrolled: '' }
      }
      throw refusing(enrolledHere, { named: short(key) })
    }
    const payload = { address: input.address, key, alg, label: pending(input.label), by, enrolled: today }
    const next = evolved(state, { op, actor, date: today, payload }).devices.get(key)!
    decided(op, {
      address: input.address,
      named: short(key),
      key: next.key,
      holder: next.address,
      enrolled: day(next.enrolled),
      enrolledBy: next.enrolled_by,
      actor,
      device: by,
      today: day(today),
    })
    if (!(await people.enrol(next, input.label))) {
      throw refusing(enrolledHere, { named: short(key) })
    }
    return { ...input, key, alg, by, enrolled: next.enrolled }
  },
  // The label is the person's own wording, personal data: the log
  // commits to it, to the device that signed the enrolment and to the
  // algorithm the key is in.
  payload: (v) => ({ address: v.address, key: v.key, alg: v.alg, label: personal('person.device.label', v.address, v.label), by: v.by, enrolled: v.enrolled }),
})

// Enrols devices, a call of them, each its own.
export function enrolDevice(items: readonly Enrol[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Enrolled>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => enrolment(i, deps.actor, open)))
}
