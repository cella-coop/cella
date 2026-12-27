import type { Db } from '@cella/org-db'

// What account-motion's handler needs of storage, said by what the graft
// does and never by how a system does it (architecture/package.md, "Ports and
// drivers, laid out"). Its pg driver, `drivers/pg/policies.ts`, implements it.
export interface Policies {
  // Whether the policy is a rule marking a value the account feat reads.
  reads(policy: string): Promise<boolean>
}

// Opens the port on a connection or a write's transaction, so its
// statements run where the handler runs.
export type Open = (tx: Db) => Policies
