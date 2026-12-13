import type { Db } from '@cella/org-db'
import type { Evolved, Journal } from '../../shared/models/evolve.ts'
import type { Role } from '../../shared/models/jurisdiction.ts'

// What a posting decides on: the journal as evolve holds it, its counter's
// last number and, for a correction, the entry it corrects with its lines,
// a person's figure as an uncommitted commitment; the coop's base
// currency; and the write's verdict date.
export interface Loaded {
  journal: Journal
  base: string
  today: string
}

// What transaction's handlers need of storage, said by what the feat does
// and never by how a system does it (architecture.md, "Ports and
// drivers"). Its pg driver, `drivers/pg/entries.ts`, implements it.
export interface Entries {
  // Reads the journal's counter, the coop's base currency and the verdict
  // date, and the entry `corrects` names, if any, with its lines; the
  // journal holds no entry where there is none.
  load(corrects: string | null): Promise<Loaded>
  // Writes the entry evolve made, under its id, and its lines, each a
  // person's with the figure `figures` names at its place, ordered by a
  // receipt, only where the journal's counter is still `last`, its
  // version; returns its receipt, or null where another posting moved the
  // journal since.
  append(next: Evolved, last: number, figures: number[]): Promise<{ receipt: string } | null>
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
