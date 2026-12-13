import type { Db } from '@cella/org-db'

// What account-membership's handlers need of storage, said by what the
// graft does and never by how a system does it (architecture.md, "Ports
// and drivers"). Its pg driver, `drivers/pg/holders.ts`, implements it.
export interface Holders {
  // Whether the member holds a capital account not yet frozen.
  unfrozen(member: string): Promise<boolean>
}

// Opens the port on a connection or a write's transaction, so its
// statements run where the handler runs.
export type Open = (tx: Db) => Holders
