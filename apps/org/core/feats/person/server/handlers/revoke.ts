import type { Outcome } from '@cella/org-actions'
import { write, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Revoke, Revoked } from '../../shared/models/device.ts'
import type { Open } from '../ports/index.ts'

const op = 'person:device:revoke' satisfies keyof typeof actions

// Revokes a device on the verdict date. Signed from another of the
// person's devices: the keyring reads the write's own state, so a device
// revoking itself is no longer current when the notary checks it.
export async function revoke(input: Revoke, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Revoked>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => ({ key: input.key, revoked: await open(tx).revoke(input.key) }),
    payload: (v) => ({ ...v }),
  })
}
