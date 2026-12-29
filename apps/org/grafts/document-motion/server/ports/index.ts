import type { Db } from '@cella/org-db'

// A document generated from its circle's policies, and the day it is
// generated anew from.
export interface Regenerating {
  document: string
  day: string
}

// What document-motion's reaction needs of storage, said by what the
// graft does and never by how a system does it (architecture/package.md, "Ports
// and drivers, laid out"). Its pg driver, `drivers/pg/generating.ts`, implements it.
export interface Generating {
  // The documents generated from the policies of the circle a policy
  // adopted or ended by the action sits in, each with the day the
  // adopted policy applies or the ended one ends.
  generated(action: string): Promise<Regenerating[]>
}

// Opens the port on the connection the reaction is handed, so its
// statements run where the handler runs.
export type Open = (tx: Db) => Generating
