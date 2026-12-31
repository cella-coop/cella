import type { Db } from '@cella/org-db'
import type { Evolved, Status } from '../../shared/models/expense.ts'
import type { Category } from '../../shared/models/jurisdiction.ts'

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// What a claim needs before evolve makes it: its number, reserved, its
// circle, the one it names or the root's, and its currency, the coop's
// base.
export interface Claim {
  expense: string
  circle: string
  currency: string
}

// The member's own words of a claim, which the append writes and the log
// commits to.
export interface Words {
  label: string
  receipt: string | null
}

// What expense's handlers need of storage, said by what the feat does and
// never by how a system does it (architecture/package.md, "Ports and drivers, laid out").
// Its pg driver, `drivers/pg/expenses.ts`, implements it.
export interface Expenses {
  // Reserves a claim's number and names its circle and currency, with
  // who writes and the verdict date.
  claim(circle: string | null): Promise<Claim & { by: By }>
  // Reads an expense as evolve holds it, the label and receipt no move
  // changes left uncommitted, as the connection it is opened on reads:
  // opened on the reader's, before the write's transaction, null where
  // there is none or its reader cannot read it.
  load(expense: string): Promise<Evolved | null>
  // Who writes and the verdict date, as the write's transaction reads them.
  by(): Promise<By>
  // The jurisdiction whose levies its expenses bear, as the database's
  // record names it, its province where it names one (`CA-QC`).
  levying(): Promise<string>
  // The categories the build's jurisdiction charges an expense to, as
  // its data holds them.
  categories(): Promise<Category[]>
  // Writes the expense evolve left: a claim, `from` null, inserted with
  // the member's own words; a move only where the expense is still in
  // `from`, the status it was loaded in. False where it changed no row.
  append(next: Evolved, from: Status | null, words?: Words): Promise<boolean>
  // Writes a draft's fields as evolve left them, with the member's own
  // words, only where it is still a draft. False where it changed no row.
  edit(next: Evolved, words: Words): Promise<boolean>
  // Locks an expense's row and returns the hash of its saved body, empty
  // for none.
  lock(expense: string): Promise<string>
  // Saves an expense's body and returns its owning circle and the
  // snapshot as the log keeps it, or null where there is no such expense.
  save(expense: string, snapshot: Uint8Array): Promise<{ circle: string; snapshot: unknown } | null>
}

// Opens the port on a connection: on the reader's for a load, which reads
// as they do, and on the transaction a write hands its state for the rest,
// so its statements run inside the notary's transaction.
export type Open = (tx: Db) => Expenses
