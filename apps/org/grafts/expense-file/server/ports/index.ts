import type { Db } from '@cella/org-db'

// What expense-file's handlers need of storage, said by what the graft
// does and never by how a system does it (architecture.md, "Ports and
// drivers"). Its pg driver, `drivers/pg/receipts.ts`, implements it.
export interface Receipts {
  // The circle an expense is in, none where it does not exist.
  circle(expense: string): Promise<string | undefined>
  // Attaches a stored file to the expense as its receipt.
  attach(expense: string, file: string): Promise<void>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Receipts
