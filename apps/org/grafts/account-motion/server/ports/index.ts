import type { Db } from '@cella/org-db'

// What account-motion's handler needs of storage, said by what the graft
// does and never by how a system does it (architecture.md, "Ports and
// drivers"). Its pg driver, `drivers/pg/policies.ts`, implements it.
export interface Policies {
  // Whether the policy is a rule marking a value the account feat reads.
  reads(policy: string): Promise<boolean>
}

// Opens the port on a connection or a write's transaction, so its
// statements run where the handler runs.
export type Open = (tx: Db) => Policies
