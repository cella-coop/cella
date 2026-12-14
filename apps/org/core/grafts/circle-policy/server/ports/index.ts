import type { Db } from '@cella/org-db'
import type { Granted } from '../../shared/models/index.ts'

// What the graft's handlers need of storage, said by what it does and
// never by how a system does it (architecture.md, "Ports and drivers").
// Its pg driver, `drivers/pg/mandate.ts`, implements it.
export interface Mandates {
  // Grants the mandate a policy marks, revoking that of the policy it
  // replaces, and returns them.
  grant(policy: string): Promise<Granted>
  // Revokes the mandate of a policy that ends, and returns it with every
  // mandate revoked under it.
  revoke(policy: string): Promise<Granted>
}

// Opens the port on the transaction of the write that adopts or ends a
// policy.
export type Open = (tx: Db) => Mandates
