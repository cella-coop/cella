import type { Db } from '@cella/org-db'
import type { Copied } from '../../shared/models/evolve.ts'

// The records of returns whose body an editor saves, each by its id.
export type Bodied = 'terms' | 'distribution'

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
// never by how a system does it (architecture.md, "Ports and drivers").
// Its pg driver, `drivers/pg/returns.ts`, implements it.
export interface Returns {
  // Reads the terms copied from a policy, null where none are, and what
  // of it terms would copy, null where it is no work share rule this feat
  // reads, with who writes and the verdict date.
  loadRule(policy: string): Promise<{ terms: Copied | null; rule: Rule | null; by: By }>
  // Copies a rule's values into the terms evolve made, by
  // `returns.terms_from`, and returns their id, empty where none were
  // made; refused where the rule is copied already.
  appendTerms(policy: string): Promise<string>
  // Drafts a year's distribution of a surplus in cents, or drafts it
  // again, under the basis of the terms governing the year, and returns
  // its id, currency and owning circle.
  draft(year: number, surplus: number): Promise<{ id: string; currency: string; circle: string }>
  // Splits a distribution's surplus in cents into its shares, one of each
  // kind at its percent in hundredths, to the cent, replacing those it
  // held; a share of nothing has no row.
  split(distribution: string, surplus: number, kinds: readonly string[], percents: number[]): Promise<void>
  // Approves a distribution on the verdict date and returns the day and
  // its currency, or null where there is no such distribution.
  approve(distribution: string): Promise<{ approved: string; currency: string } | null>
  // Makes the workers' parts of an approved distribution, as each basis's
  // registered division answers them, and returns them by worker and
  // basis.
  divide(distribution: string): Promise<Made[]>
  // Marks a distribution distributed on the verdict date and returns the
  // day, its year, its surplus in cents and its currency, or null where
  // there is no such distribution.
  distribute(distribution: string): Promise<{ distributed: string; year: number; surplus: string; currency: string } | null>
  // Locks a record's row and returns the hash of its saved body, empty for
  // none.
  lock(record: Bodied, id: string): Promise<string>
  // Saves a record's body and returns its owning circle and the snapshot
  // as the log keeps it, or null where there is no such record.
  save(record: Bodied, id: string, snapshot: Uint8Array): Promise<{ circle: string; snapshot: unknown } | null>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Returns
