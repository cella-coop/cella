import { refusal, type Db } from '@cella/org-db'
import type { Enrol } from '../../shared/models/device.ts'
import type { Open } from '../ports/index.ts'
import { algorithm, evolved, keyed, pending } from './evolved.ts'

// Enrols a person's first device, inside a child's write: a hire or an
// invitation taken up gives someone the device they sign with from the
// start, enrolled on the verdict date by no device, in the algorithm the
// child names. Load: the device and the verdict date, a key enrolled
// already, to anyone, refused, and one naming no algorithm or not a key of
// the algorithm it names. Evolve: the device made from none, as the
// child's entry will enrol it. Append: it inserted. The child's guard
// checks its write enrolled it.
export async function enrolling(tx: Db, input: Enrol, open: Open): Promise<{ enrolled: string }> {
  const people = open(tx)
  const alg = algorithm(input.alg)
  const key = keyed(input.key, alg)
  const state = await people.load({ devices: [key] })
  const today = await people.today()
  if (state.devices.has(key)) {
    throw refusal('this device key is enrolled already')
  }
  const enrolled = { address: input.address, key, alg, label: pending(input.label) }
  const next = evolved(state, { op: '', actor: '', date: today, payload: {} }, { enrolled }).devices.get(key)!
  if (!(await people.enrol(next, input.label))) {
    throw refusal('this device key is enrolled already')
  }
  return { enrolled: next.enrolled }
}
