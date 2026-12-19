import type { Db } from '@cella/org-db'
import type { Place } from '../../shared/models/actions.ts'
import type { Shared } from '../../shared/models/evolve.ts'

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// A project as membership-project's handlers and rules read it: its
// owning circle, which the guards read, its currency, a share's, and the
// day it was archived, or null.
export interface Held {
  circle: string
  id: string
  currency: string
  archived: string | null
}

// What membership-project's handlers need of storage, said by what the
// graft does and never by how a system does it (architecture.md, "Ports
// and drivers"). Its pg driver, `drivers/pg/places.ts`, implements it.
export interface Places {
  // Whether the connection it is opened on reads the project: opened on
  // the reader's, before the write's transaction, false where there is
  // none or its reader cannot read it.
  reads(project: string): Promise<boolean>
  // Reads the project named, null where there is none, and its project members as
  // evolve holds it, null where it has none, with who writes and the
  // verdict date.
  load(project: string): Promise<{ project: Held | null; placed: Place | null; by: By }>
  // Reads the project named, null where there is none, with the id the
  // share it is granted next takes, who writes and the verdict date.
  claim(project: string): Promise<{ project: Held | null; share: number; by: By }>
  // Writes the project members evolve left the project, its lead and its members
  // replaced whole, or none where evolve left it none: a placing is
  // confluent, the last one winning, so it checks no version.
  place(project: string, next: Place | null): Promise<void>
  // Writes the share evolve granted; the graft's trigger judges it against
  // what is left of the budget under the project's lock, the bound.
  grant(next: Shared): Promise<void>
}

// Opens the port on a connection: on the reader's for `reads`, which
// reads as they do, and on the transaction a write hands its state for
// the rest, so its statements run inside the notary's transaction.
export type OpenPlaces = (tx: Db) => Places
