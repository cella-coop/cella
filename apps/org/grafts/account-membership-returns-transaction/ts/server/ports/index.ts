import type { Db } from '@cella/org-db'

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

// A part's credit as it is recorded, its amount in minor units.
export interface Credit {
  distribution: string
  member: string
  account: string
  shares: number
  cents: number
  until: string
  entry: string
}

// What account-membership-returns-transaction's handlers need of
// storage, said by what the graft does and never by how a system does it
// (architecture.md, "Ports and drivers"). Its pg driver,
// `drivers/pg/credits.ts`, implements it.
export interface Credits {
  // The member's part of the distribution, where it buys shares.
  part(distribution: string, member: string): Promise<Part | undefined>
  // Whether the member was credited their part of the distribution.
  credited(distribution: string, member: string): Promise<boolean>
  // Records a part's credit, in the distribution's currency, which it
  // returns.
  credit(credit: Credit): Promise<string>
  // The members whose part of the distribution buys shares, in turn.
  employable(distribution: string): Promise<string[]>
}

// Opens the port on a connection or a write's transaction, so its
// statements run where the handler runs.
export type Open = (tx: Db) => Credits
