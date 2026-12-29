import type { Db } from '@cella/org-db'

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// What account-transaction's handler needs of storage, said by what the
// graft does and never by how a system does it (architecture/package.md, "Ports
// and drivers, laid out"). Its pg driver, `drivers/pg/entries.ts`, implements it.
export interface Entries {
  // The circle a journal entry is booked in and the date it is booked
  // on, null where the journal holds no such entry, with who writes and
  // the verdict date.
  load(entry: string): Promise<{ circle: string | undefined; date: string | null; by: By }>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Entries
