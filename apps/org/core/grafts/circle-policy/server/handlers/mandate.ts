import type { Db } from '@cella/org-db'
import { copies, evolve, type Granted } from '../../shared/models/index.ts'
import type { Open } from '../ports/index.ts'

// Grants what an adopted policy grants, in the transaction of the write
// that adopts it: its terms and what it and the policy it replaces
// granted loaded; made through the circles' writes, which give the
// mandate its id, as its terms make them (`copies`): the replaced
// policy's grant withdrawn the day this one applies, with every mandate
// issued under its mandate, then each copy, then the mandate, issued by
// the circle that adopted it under the mandate it holds, or the right;
// and the adoption read, with the mandate and the revocations those
// writes return, as the graft's domain event, `granted`, evolved on what
// was loaded, which refuses a policy granted already or a mandate its
// terms do not make. The graft holds no table: the circles' writes are
// its append. Unsound values are refused by the circles' SQL as it copies
// them, and `circle_policy.grants`, which the motion feat attaches to the
// adoption, judges the write again. Returns the mandate, or null for a
// policy of another kind, and those revoked.
export async function granting(tx: Db, policy: string, open: Open): Promise<Granted> {
  const port = open(tx)
  const { terms, applies, state } = await port.load(policy)
  const made = await port.grant(policy, terms.replaces, applies, copies(terms), terms.kind === 'mandate' || terms.kind === 'right')
  evolve(state, { type: 'granted', n: 0, policy, terms, applies, mandate: made.mandate, revoked: made.revoked })
  return made
}

// Revokes what an ended policy granted, in the transaction of the write
// that ends it, on the day it ends: its copies, and its mandate with
// every mandate issued under it, down the provenance tree, a write
// received after it refused, a share granted before it running out on
// its own; read as the graft's domain event, `revoked`, and evolved on
// what was loaded, which refuses a mandate other than the one the policy
// granted. Returns the mandate, or null, and those revoked, the mandate
// first. `circle_policy.revokes` checks it did.
export async function revoking(tx: Db, policy: string, open: Open): Promise<Granted> {
  const port = open(tx)
  const { ends, state } = await port.load(policy)
  if (ends === null) {
    return { mandate: null, revoked: [] }
  }
  const made = await port.revoke(policy, ends)
  evolve(state, { type: 'revoked', n: 0, policy, ends, mandate: made.mandate, revoked: made.revoked })
  return made
}
