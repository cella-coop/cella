import type { Db } from '@cella/org-db'
import type { Linked } from '../../shared/models/evolve.ts'
import type { Attaching } from '../../shared/models/rules.ts'

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// An expense as expense-file's rules read it, with its owning circle,
// which the guards read.
export interface Claimed {
  circle: string
  id: string
  member: string
  status: NonNullable<Attaching['status']>
}

// What expense-file's handlers need of storage, said by what the graft
// does and never by how a system does it (architecture/package.md, "Ports and
// drivers, laid out"). Its pg driver, `drivers/pg/receipts.ts`, implements it.
export interface Receipts {
  // Reads the expense the command names as the connection it is opened
  // on reads it: opened on the reader's, before the write's transaction,
  // null where there is none or its reader cannot read it; on the
  // write's, as a claim reads the expense it makes.
  expense(expense: string): Promise<Claimed | null>
  // Reads the expense's receipts as evolve holds them, by file, with who
  // writes and the verdict date, as the write's transaction reads them.
  load(expense: string): Promise<{ linked: Map<string, Linked>; by: By }>
  // Writes the link evolve made: a receipt is confluent, two attached
  // commuting, so it checks no version.
  append(next: Linked): Promise<void>
}

// Opens the port on a connection: on the reader's for the expense an
// attachment loads, which reads as they do, and on the transaction a
// write hands its state for the rest, so its statements run inside the
// notary's transaction.
export type Open = (tx: Db) => Receipts
