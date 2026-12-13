import type { Db } from '@cella/org-db'

// What document-membership's write needs of storage, said by what the
// graft does and never by how a system does it (architecture.md, "Ports
// and drivers"). Its pg driver, `drivers/pg/reading.ts`, implements it.
export interface Reading {
  // The circle a version sits in, none where there is no such version.
  circleOf(version: string): Promise<string | undefined>
  // Marks a version read by a member on the verdict date, keeping the
  // first day: the day it was first read.
  read(version: string, member: string): Promise<string>
}

// Opens the port on a write's transaction, so its statements run where
// the handler runs.
export type Open = (tx: Db) => Reading
