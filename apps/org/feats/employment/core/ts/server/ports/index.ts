import type { Db } from '@cella/org-db'
import type { Hire } from '../../shared/models/worker.ts'

// What employment's handlers need of storage, said by what the feat does
// and never by how a system does it (architecture.md, "Ports and
// drivers"). Its pg driver, `drivers/pg/staff.ts`, implements it.
export interface Staff {
  // Whether an address is a worker's already.
  taken(address: string): Promise<boolean>
  // Records the worker and their contract, with the register's copy of
  // their name, hired on the verdict date, and returns that day.
  hire(input: Hire): Promise<string>
  // A worker's owning circle, or null for an address the coop employs
  // under no contract.
  circle(address: string): Promise<string | null>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Staff
