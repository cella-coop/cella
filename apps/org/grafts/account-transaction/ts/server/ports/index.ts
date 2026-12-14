import type { Db } from '@cella/org-db'

// What account-transaction's handler needs of storage, said by what the
// graft does and never by how a system does it (architecture.md, "Ports
// and drivers"). Its pg driver, `drivers/pg/entries.ts`, implements it.
export interface Entries {
  // The circle a journal entry is booked in.
  circle(entry: string): Promise<string | undefined>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Entries
