import type { Db } from '@cella/org-db'
import type { Opened } from '../../shared/models/path.ts'

// Who writes, and the write's verdict date and the day before it, as the
// notary reads them.
export interface By {
  actor: string
  today: string
  eve: string
}

// A worker as employment-membership's rules read them: their hire, and
// their owning circle, which the guards read.
export interface Worker {
  address: string
  start: string
  circle: string
}

// A membership as employment-membership's rules read it: its status and
// the day its member applied.
export interface Member {
  status: string
  applied: string | null
}

// What employment-membership's handler needs of storage, said by what the
// graft does and never by how a system does it (architecture/package.md, "Ports
// and drivers, laid out"). Its pg driver, `drivers/pg/candidacy.ts`, implements it.
export interface Candidacies {
  // Whether the connection it is opened on reads the worker: opened on
  // the reader's, before the write's transaction, false where there is
  // none or its reader cannot read it.
  reads(worker: string): Promise<boolean>
  // Reads the worker the command names, their membership and their
  // candidacy as evolve holds it, each null where there is none, with who
  // writes on the verdict date.
  load(worker: string): Promise<{ worker: Worker | null; member: Member | null; candidacy: Opened | null; by: By }>
  // Writes the candidacy evolve left: one to a worker, which its key
  // holds.
  append(next: Opened): Promise<void>
}

// Opens the port on a connection: on the reader's for `reads`, which
// reads as they do, and on the transaction a write hands its state for
// the rest, so its statements run inside the notary's transaction.
export type OpenCandidacies = (tx: Db) => Candidacies
