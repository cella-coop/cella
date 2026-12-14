import { atomic, call, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/actions.ts'
import type { Revoke, Revoked } from '../../shared/models/device.ts'
import type { Open } from '../ports/index.ts'

const op = 'person:device:revoke' satisfies keyof typeof actions

// Revokes a device on the verdict date. Signed from another of the
// person's devices: the keyring reads the write's own state, so a device
// revoking itself is no longer current when the notary checks it.
const revoking = (input: Revoke, open: Open): Write<Revoked> => ({
  op,
  request: input,
  state: async (tx) => ({ key: input.key, revoked: await open(tx).revoke(input.key) }),
  payload: (v) => ({ ...v }),
})

// Revokes devices, a call of them, each its own.
export function revokeDevice(items: readonly Revoke[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Revoked>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => revoking(i, open)))
}
