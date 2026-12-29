import type { Db } from '@cella/org-db'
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

// A running tenure of the project lead or project member role held for
// a project, by its seat id, the circle it is held in, its holder and its
// role.
export interface Tenure {
  seat: number
  circle: string
  member: string
  role: string
}

// What membership-project's handlers need of storage, said by what the
// graft does and never by how a system does it (architecture/package.md, "Ports
// and drivers, laid out"). Its pg driver, `drivers/pg/places.ts`, implements it.
export interface Places {
  // Whether the connection it is opened on reads the project: opened on
  // the reader's, before the write's transaction, false where there is
  // none or its reader cannot read it.
  reads(project: string): Promise<boolean>
  // Reads the project named, null where there is none, the running
  // tenures of the project lead and project member roles held for it, the
  // first of the people named who is no active member on the verdict
  // date, null where every one is, who writes and the verdict date.
  load(project: string, named: readonly string[]): Promise<{ project: Held | null; tenures: Tenure[]; inactive: string | null; by: By }>
  // Reads the project named, null where there is none, with the id the
  // share it is granted next takes, who writes and the verdict date.
  claim(project: string): Promise<{ project: Held | null; share: number; by: By }>
  // Seats a person in a role for the project, in its circle, from the
  // verdict date, and ends a tenure so held on it, by core's published
  // tenure write; each answers the seat's id, 0 where none ran to end.
  seat(circle: string, member: string, role: string, project: string): Promise<number>
  unseat(circle: string, member: string, role: string, project: string): Promise<number>

  // Writes the share evolve granted; the graft's trigger judges it against
  // what is left of the budget under the project's lock, the bound.
  grant(next: Shared): Promise<void>
}

// Opens the port on a connection: on the reader's for `reads`, which
// reads as they do, and on the transaction a write hands its state for
// the rest, so its statements run inside the notary's transaction.
export type OpenPlaces = (tx: Db) => Places
