import type { Db } from '@cella/org-db'

// What contact-project's handler needs of storage, said by what the
// graft does and never by how a system does it (architecture.md,
// "Ports and drivers"). Its pg driver, `drivers/pg/commissions.ts`, implements it.
export interface Commissions {
  // Links the project to the contact it is for, moving it where it was
  // linked.
  link(project: string, contact: string): Promise<void>
  // The circle a project is in, none where it does not exist.
  circle(project: string): Promise<string | undefined>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Commissions
