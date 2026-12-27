import type { Db } from '@cella/org-db'
import type { Instalments, Planned } from '../../shared/models/evolve.ts'

// What a subscription a member spreads owes, as the plan reads it: each
// instalment in minor units, as Postgres returns it, null where nothing
// is owed; the subscription's currency, the coop's base where there is
// none; and the circle of the capital account it pays into, null where
// the member has no subscription.
export interface Owed {
  each: string | null
  currency: string
  circle: string | null
}

// Who writes, as the write's transaction reads it, and the verdict date.
export interface By {
  actor: string
  today: string
}

// What account-membership-payslip-transaction's handler needs of storage,
// said by what the graft does and never by how a system does it
// (architecture/package.md, "Ports and drivers, laid out"). Its pg driver,
// `drivers/pg/plans.ts`, implements it.
export interface Plans {
  // What the member owes on their subscription, divided by the
  // instalments and rounded up to the cent.
  owed(member: string, instalments: number): Promise<Owed>
  // The member's plan, what their pay withheld and paid in, as evolve
  // holds them, each figure left out, and none of the commitments of the
  // plans spread before, with who writes and the verdict date.
  load(member: string): Promise<{ theirs: Instalments; by: By }>
  // Makes or replaces the member's plan as evolve made it, each
  // instalment so many cents.
  appendPlan(next: Planned, each: number): Promise<void>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Plans
