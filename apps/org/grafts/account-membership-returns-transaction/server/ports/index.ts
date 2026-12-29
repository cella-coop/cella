import type { Db } from '@cella/org-db'
import type { Credits as Theirs, CreditMade } from '../../shared/models/evolve.ts'

// A worker's part of a distribution as the credit reads it: the verdict
// date and the split's year, the distribution's currency, the shares the
// part buys and their capital in minor units, as Postgres returns it, the
// day the shares are held until, the worker's capital account not frozen,
// null where they hold none, and the work share owed's code.
export interface Part {
  day: string
  year: number
  currency: string
  shares: number
  capital: string
  until: string
  account: string | null
  owed: string
}

// Who writes, as the write's transaction reads it, and the verdict date.
export interface By {
  actor: string
  today: string
}

// What account-membership-returns-transaction's handlers need of
// storage, said by what the graft does and never by how a system does it
// (architecture/package.md, "Ports and drivers, laid out"). Its pg driver,
// `drivers/pg/credits.ts`, implements it.
export interface Credits {
  // The member's part of the distribution, where it buys shares.
  part(distribution: string, member: string): Promise<Part | undefined>
  // The member's credit of the distribution as evolve holds it, its
  // figures left out, none where they were not credited, with who writes
  // and the verdict date.
  load(distribution: string, member: string): Promise<{ theirs: Theirs; by: By }>
  // Records the credit evolve made, so many shares worth so many cents,
  // only where no other write credited the part: false where one did
  // since the load.
  appendCredit(next: CreditMade, shares: number, cents: number): Promise<boolean>
  // The members whose part of the distribution buys shares, in turn.
  employable(distribution: string): Promise<string[]>
}

// Opens the port on a connection or a write's transaction, so its
// statements run where the handler runs.
export type Open = (tx: Db) => Credits
