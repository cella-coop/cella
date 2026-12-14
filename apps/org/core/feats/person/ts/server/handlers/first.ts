import type { Db } from '@cella/org-db'
import type { Enrol } from '../../shared/models/device.ts'
import type { Open } from '../ports/index.ts'

// Enrols a person's first device, inside a child's write: a hire or an
// invitation taken up gives someone the device they sign with from the
// start, enrolled on the verdict date by no device. A key enrolled
// already, to anyone, is refused. The child's guard checks its write
// enrolled it.
export async function enrolling(tx: Db, input: Enrol, open: Open): Promise<{ enrolled: string }> {
  const people = open(tx)
  if (await people.enrolled(input.key)) {
    throw new Error('this device key is enrolled already')
  }
  return { enrolled: await people.enrol(input, null) }
}
