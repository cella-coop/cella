import type { Db } from '@cella/org-db'

// The records of the books whose body an editor saves, each by its key: an
// account by its code, a period by its month, terms by their id.
export type Bodied = 'account' | 'period' | 'terms'

// What account's handlers need of storage, said by what the feat does
// and never by how a system does it (architecture.md, "Ports and
// drivers"). Its pg driver, `drivers/pg/books.ts`, implements it.
export interface Books {
  // Opens a period of the books, a month, unless it is there already.
  open(month: string): Promise<void>
  // Closes a period on the verdict date and returns the day, empty where
  // there is no such period.
  close(month: string): Promise<string>
  // Makes terms of the capital rule a policy marks, and returns their id
  // and the day they were adopted, each empty where none were made.
  adopt(policy: string): Promise<{ terms: string; adopted: string }>
  // Freezes every account the holder holds that is not frozen yet, and
  // returns the codes frozen.
  freeze(holder: string): Promise<string[]>
  // Returns the circles of every account the holder holds, each once, in
  // order, frozen or not.
  circles(holder: string): Promise<string[]>
  // Opens an account the chart lacks, of its code's class's kind and
  // under the longest code that begins its own, and returns its code;
  // none where the chart holds it or its code is of no class.
  chart(code: string, label: string): Promise<string[]>
  // Opens a capital account for its holder, the next code under its
  // parent, and returns its code, or null where the chart holds no such
  // parent.
  hold(parent: string, label: string, holder: string): Promise<string | null>
  // Locks a record's row and returns the hash of its saved body, empty for
  // none.
  lock(record: Bodied, key: string): Promise<string>
  // Returns a record's owning circle, null where there is no such record.
  circle(record: Bodied, key: string): Promise<string | null>
  // Saves a record's body and returns its owning circle and the snapshot
  // as the log keeps it, or null where there is no such record.
  save(record: Bodied, key: string, snapshot: Uint8Array): Promise<{ circle: string; snapshot: unknown } | null>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Books
