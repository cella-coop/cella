import type { Db } from '@cella/org-db'
import type { Charted, Copied, Kept } from '../../shared/models/evolve.ts'

// The records of the books whose body an editor saves, each by its key: an
// account by its code, a period by its month, terms by their id.
export type Bodied = 'account' | 'period' | 'terms'

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// An account as the load reads it: as evolve holds it, a capital
// account's label left uncommitted, and its owning circle.
export type Held = Charted & { circle: string }

// What of a capital rule its terms copy and evolve reads: the day it was
// adopted, and the months after an exit its repayments span, null where
// it marks too little to say.
export interface Rule {
  adopted: string
  span: number | null
}

// What account's handlers need of storage, said by what the feat does
// and never by how a system does it (architecture/package.md, "Ports and
// drivers, laid out"). Its pg driver, `drivers/pg/books.ts`, implements it. Each
// load reads with who writes and the verdict date; each append writes
// what evolve left only where it is as the load read it.
export interface Books {
  // Reads every period of the books.
  loadPeriods(): Promise<{ periods: Kept[]; by: By }>
  // Reads the chart, or the accounts a holder holds where one is named.
  loadChart(holder?: string): Promise<{ accounts: Held[]; by: By }>
  // Reads the terms copied from a policy, null where none are, and what
  // of it terms would copy, null where it is no capital rule this feat
  // reads.
  loadRule(policy: string): Promise<{ terms: Copied | null; rule: Rule | null; by: By }>
  // Writes a period evolve left: one opened, `from` null, inserted where
  // the books lack it; one closed only where it is still as loaded.
  // False where it changed no row.
  appendPeriod(next: Kept, from: Kept | null): Promise<boolean>
  // Inserts the accounts evolve opened, each only where the chart still
  // lacks its code, and returns how many it inserted.
  appendOpened(accounts: Charted[]): Promise<number>
  // Freezes the accounts evolve froze, each only where it is still
  // unfrozen, still the holder's and still in the circle it was loaded
  // in, and returns how many it froze.
  appendFrozen(holder: string, accounts: Held[]): Promise<number>
  // Copies a rule's values into the terms evolve made, by
  // `account.terms_from`, and returns their id, empty where none were
  // made.
  appendTerms(policy: string): Promise<string>
  // Locks a record's row and returns the hash of its saved body, empty for
  // none.
  lock(record: Bodied, key: string): Promise<string>
  // Returns a record's owning circle, as the connection it is opened on
  // reads: null where there is no such record, or, opened on the
  // reader's, where they cannot read it.
  circle(record: Bodied, key: string): Promise<string | null>
  // Saves a record's body and returns its owning circle and the snapshot
  // as the log keeps it, or null where there is no such record.
  save(record: Bodied, key: string, snapshot: Uint8Array): Promise<{ circle: string; snapshot: unknown } | null>
}

// Opens the port on a connection: on the reader's for a load, whose
// `circle` reads as they do, and on the transaction a write hands its
// state for the rest, so its statements run inside the notary's
// transaction.
export type Open = (tx: Db) => Books
