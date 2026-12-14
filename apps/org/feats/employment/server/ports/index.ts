import type { Db } from '@cella/org-db'
import type { Evolved } from '../../shared/models/evolve.ts'

// What employment's handlers need of storage, said by what the feat does
// and never by how a system does it (architecture.md, "Ports and
// drivers"). Its pg driver, `drivers/pg/staff.ts`, implements it.

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

export interface Staff {
  // Reads the worker an address names as evolve holds them, their name a
  // commitment yet to be made, with who writes and the verdict date; the
  // worker null where there is none, which is a hire's version.
  load(address: string): Promise<{ worker: Evolved | null; by: By }>
  // Writes the worker a hire evolved from none, with the register's copy
  // of their name, the command's own, only where no worker holds their
  // address still. False where it wrote no row.
  append(next: Evolved, name: string): Promise<boolean>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Staff
