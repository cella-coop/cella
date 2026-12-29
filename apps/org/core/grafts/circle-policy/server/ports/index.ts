import type { Db } from '@cella/org-db'
import type { Evolved, Granted, Table, Terms } from '../../shared/models/index.ts'

// A policy as its grant or revocation loads it: its terms as the
// register holds them, the day it applies and the day it ends, none
// where it ends on none, and what it and the policy it replaces granted,
// as evolve holds it.
export interface Loaded {
  terms: Terms
  applies: string
  ends: string | null
  state: Evolved
}

// What the graft's handlers need of storage, said by what it does and
// never by how a system does it (architecture/package.md, "Ports and drivers, laid out").
// Its pg driver, `drivers/pg/mandate.ts`, implements it.
export interface Mandates {
  // Reads a policy's terms and what it and the policy it replaces
  // granted.
  load(policy: string): Promise<Loaded>
  // Makes through the circles' writes what an adopted policy grants: what
  // the policy it replaces granted withdrawn the day it applies, then
  // each copy its terms make, then, where it is a mandate or right
  // policy, its mandate or right. Returns the mandate, the right and
  // every mandate revoked.
  grant(policy: string, replaces: string | null, applies: string, copies: readonly Table[], grants: boolean): Promise<Granted>
  // Withdraws what a policy that ends granted, the day it ends, and
  // returns its mandate with every mandate revoked under it.
  revoke(policy: string, ends: string): Promise<Granted>
}

// Opens the port on the transaction of the write that adopts or ends a
// policy.
export type Open = (tx: Db) => Mandates
