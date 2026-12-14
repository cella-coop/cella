import type { Outcome } from '@cella/org-actions'
import { personal, write, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Enrol, Enrolled } from '../../shared/models/device.ts'
import type { Open } from '../ports/index.ts'

const op = 'person:device:enrol' satisfies keyof typeof actions

// Enrols a device under the person's address on the verdict date, naming
// the device that signed. The keyring has already checked that the signer
// is a current device of the actor; `person.enrols` that the address is the
// actor's and the row this write's.
export async function enrol(input: Enrol, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Enrolled>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx, proof) => ({ ...input, by: proof.device, enrolled: await open(tx).enrol(input, proof.device) }),
    // The label is the person's own wording, personal data: the log
    // commits to it, and to the device that signed the enrolment.
    payload: (v) => ({ address: v.address, key: v.key, label: personal('person.device.label', v.address, v.label), by: v.by, enrolled: v.enrolled }),
  })
}
