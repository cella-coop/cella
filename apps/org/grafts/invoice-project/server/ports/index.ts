import type { Db } from '@cella/org-db'

// What invoice-project's handler needs of storage, said by what the
// graft does and never by how a system does it (architecture.md,
// "Ports and drivers"). Its pg driver, `drivers/pg/charges.ts`, implements it.
export interface Charges {
  // Names the project the invoice bills, moving it where it named
  // another.
  link(invoice: string, project: string): Promise<void>
  // The circle an invoice is in, none where it does not exist.
  circle(invoice: string): Promise<string | undefined>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Charges
