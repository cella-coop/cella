import type { Db } from '@cella/org-db'
import type { Copied, Split, Yearly } from '../../shared/models/evolve.ts'

// The records of returns whose body an editor saves, each by its id.
export type Bodied = 'terms' | 'distribution'

// A distribution as a write loaded it, its version: its row as evolve
// holds it and its shares.
export interface Loaded {
  distribution: Yearly
  shares: Split[]
}

// A bodied record as its reader loads it: its id and its owning circle.
export interface Held {
  id: string
  circle: string
}

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// What of a work share rule its terms copy and evolve reads: the day it
// was adopted.
export interface Rule {
  adopted: string
}

// A worker's part of a distribution on one basis, as the approval made
// it: its quantity, the currency a part by pay was paid in, and its
// amount in cents, each as SQL gives it, or null.
export interface Made {
  worker: string
  basis: string
  quantity: string | null
  paid_in: string | null
  cents: string | null
}

// What returns' handlers need of storage, said by what the feat does and
// never by how a system does it (architecture/package.md, "Ports and drivers, laid out").
// Its pg driver, `drivers/pg/returns.ts`, implements it.
export interface Returns {
  // Reads what of a policy terms would copy, as the connection it is
  // opened on reads: opened on the reader's, before the write's
  // transaction, null where it is no work share rule this feat reads or
  // its reader cannot read it.
  loadRule(policy: string): Promise<Rule | null>
  // Reads the terms copied from a policy, null where none are, with who
  // writes and the verdict date, as the write's transaction reads them.
  copied(policy: string): Promise<{ terms: Copied | null; by: By }>
  // Copies a rule's values into the terms evolve made, by
  // `returns.terms_from`, and returns their id, empty where none were
  // made; refused where the rule is copied already.
  appendTerms(policy: string): Promise<string>
  // Reads a distribution as evolve holds it, by its year or by its id,
  // with its shares, its parts left out, as the connection it is opened
  // on reads: opened on the reader's, before the write's transaction,
  // none where there is none or its reader cannot read it.
  load(key: { year: number } | { id: string }): Promise<Loaded | null>
  // The coop's base currency, who writes and the verdict date, as the
  // write's transaction reads them.
  by(): Promise<{ base: string; by: By }>
  // Writes the distribution evolve left and returns its owning circle:
  // one `from` did not hold inserted under the basis of the terms
  // governing its year; one it held updated only where its approval,
  // distribution, surplus and shares are still as `from` loaded them, its
  // version, read again once its row is locked, setting only what `next`
  // changed. Where `shares` are given, a draft's, they replace those it
  // held, and the governing terms' basis is set again, its surplus
  // changed or not. Null where a version moved.
  append(next: Yearly, from: Loaded | null, shares: Split[] | null): Promise<string | null>
  // Makes the workers' parts of an approved distribution, as each basis's
  // registered division answers them, and returns them by worker and
  // basis.
  divide(distribution: string): Promise<Made[]>
  // Reads a bodied record's id and owning circle as the connection it is
  // opened on reads: opened on the reader's, before the write's
  // transaction, null where there is none or its reader cannot read it.
  loadBodied(record: Bodied, id: string): Promise<Held | null>
  // Locks a record's row and returns the hash of its saved body, empty for
  // none.
  lock(record: Bodied, id: string): Promise<string>
  // Saves a record's body and returns its owning circle and the snapshot
  // as the log keeps it, or null where there is no such record.
  save(record: Bodied, id: string, snapshot: Uint8Array): Promise<{ circle: string; snapshot: unknown } | null>
}

// Opens the port on a connection: on the reader's for a load, which reads
// as they do, and on the transaction a write hands its state for the rest,
// so its statements run inside the notary's transaction.
export type Open = (tx: Db) => Returns
