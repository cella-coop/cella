import type { Db } from '@cella/org-db'
import type { Evolved } from '../../shared/models/evolve.ts'

// What employment's handlers need of storage, said by what the feat does
// and never by how a system does it (architecture/package.md, "Ports and
// drivers, laid out"). Its pg driver, `drivers/pg/staff.ts`, implements it.

// Who writes, and the write's verdict date, as the notary reads them, and
// the root circle, which is no working circle.
export interface By {
  actor: string
  today: string
  root: string | null
}

export interface Staff {
  // Reads the worker an address names as evolve holds them, their name a
  // commitment yet to be made, with who writes, the verdict date and the
  // root circle; the
  // worker null where there is none, which is a hire's version.
  load(address: string): Promise<{ worker: Evolved | null; by: By }>
  // Whether the scope holds the circle an id names, as a hire's working
  // circle must be.
  holds(circle: string): Promise<boolean>
  // Writes the worker a hire evolved from none, with the register's copy
  // of their name, the command's own, only where no worker holds their
  // address still, with the circle membership the hire made. False where it
  // wrote no row.
  append(next: Evolved, name: string): Promise<boolean>
  // Writes the last day a leaving evolved, only where the worker's last day
  // is still as loaded. False where it wrote no row.
  end(next: Evolved, from: Evolved): Promise<boolean>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Staff
