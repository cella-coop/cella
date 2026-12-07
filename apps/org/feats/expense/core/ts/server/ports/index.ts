import type { Db } from '@cella/org-db'
import type { Acted, Capture, Captured, Status } from '../../shared/models/expense.ts'

// What expense's handlers need of storage, said by what the feat does and
// never by how a system does it (architecture.md, "Ports and drivers").
// Its pg driver, `drivers/pg/expenses.ts`, implements it.
export interface Expenses {
  // Captures a claim as a draft, in the circle it names or the root's,
  // and returns it as its entry keeps it, its figures in cents.
  capture(input: Capture): Promise<Captured>
  // Moves an expense to a status on the verdict date, a decision by the
  // decider it names, and returns its owning circle, its total and the
  // day, or null where there is no such expense.
  move(expense: string, to: Exclude<Status, 'draft'>, decider?: string): Promise<Acted | null>
  // Locks an expense's row and returns the hash of its saved body, empty
  // for none.
  lock(expense: string): Promise<string>
  // Saves an expense's body and returns its owning circle and the
  // snapshot as the log keeps it, or null where there is no such expense.
  save(expense: string, snapshot: Uint8Array): Promise<{ circle: string; snapshot: unknown } | null>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Expenses
