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
// does and never by how a system does it (architecture.md, "Ports and
// drivers"). Its pg driver, `drivers/pg/receipts.ts`, implements it.
export interface Receipts {
  // Reads the expense the command names, null where there is none, and
  // its receipts as evolve holds them, by file, with who writes and the
  // verdict date.
  load(expense: string): Promise<{ expense: Claimed | null; linked: Map<string, Linked>; by: By }>
  // Writes the link evolve made: a receipt is confluent, two attached
  // commuting, so it checks no version.
  append(next: Linked): Promise<void>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Receipts
