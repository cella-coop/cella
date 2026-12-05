import type { Db } from '@cella/org-db'
import type { Role } from '../../shared/models/jurisdiction.ts'
import type { Entry, Line } from '../../shared/models/transaction.ts'

// What transaction's handlers need of storage, said by what the feat does
// and never by how a system does it (architecture.md, "Ports and
// drivers"). Its pg driver, `drivers/pg/entries.ts`, implements it.
export interface Entries {
  // Writes an entry, numbered from the journal's sequence and ordered by
  // a receipt, correcting the entry `corrects` names, if any, in the
  // currency it names, or the coop's base; returns its id, its receipt and
  // its currency.
  enter(entry: Entry, corrects: string | null): Promise<{ id: string; receipt: string; currency: string }>
  // Writes an entry's lines, numbered in the order given.
  lines(entry: string, lines: Line[]): Promise<void>
  // The code each role stands for in the jurisdiction's chart, read as
  // `transaction.code` reads it.
  codes<R extends Role>(roles: readonly R[]): Promise<{ role: R; code: string }[]>
  // Locks an entry's row and returns the hash of its saved body, empty for
  // none.
  lock(transaction: string): Promise<string>
  // Saves an entry's body and returns its owning circle and the snapshot
  // as the log keeps it, or null where there is no such entry.
  save(transaction: string, snapshot: Uint8Array): Promise<{ circle: string; snapshot: unknown } | null>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction, or on a reader's
// connection.
export type OpenEntries = (tx: Db) => Entries
