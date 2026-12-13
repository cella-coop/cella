import type { Db } from '@cella/org-db'
import type { Granted } from '../../shared/models/index.ts'
import type { Open } from '../ports/index.ts'

// Grants the mandate a mandate policy marks, in the transaction of the
// write that adopts it: its values copied into `circle.mandate`, with its
// issuer, the circle that adopted it, and the mandate it is issued under,
// none for the assembly's; and the mandate of the policy it replaces
// revoked the day it applies, with every mandate issued under it. Returns
// the mandate, or null for a policy of another kind, and those revoked.
// `circle_policy.grants`, which the motion feat attaches to the adoption, checks
// it did.
export async function granting(tx: Db, policy: string, open: Open): Promise<Granted> {
  return open(tx).grant(policy)
}

// Revokes the mandate of a mandate policy, in the transaction of the write
// that ends it, on the day it ends, and with it every mandate issued under
// it, down the provenance tree: a write received after it is refused, a
// share granted before it runs out on its own. Returns the mandate, or
// null, and those revoked, the mandate first. `circle_policy.revokes` checks it
// did.
export async function revoking(tx: Db, policy: string, open: Open): Promise<Granted> {
  return open(tx).revoke(policy)
}
