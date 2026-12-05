import type { Db } from '@cella/org-db'

// The moves that end or pause a membership, each by its verb: a
// suspension, an exclusion or a withdrawal.
export type Ending = 'suspend' | 'exclude' | 'withdraw'

// What membership's handlers need of storage, said by what the feat does
// and never by how a system does it (architecture.md, "Ports and
// drivers"). Its pg driver, `drivers/pg/members.ts`, implements it.
export interface Members {
  // Whether anyone, invited or more, holds a membership under the address.
  has(address: string): Promise<boolean>
  // Invites someone on the verdict date, holding nothing, and returns the
  // day.
  invite(address: string): Promise<string>
  // Records a link's digest, in hex, for a member on the verdict date.
  link(member: string, digest: string): Promise<void>
  // Invites an applicant on the verdict date, or marks the invitation they
  // hold already, and records the day they applied, which it returns; null
  // where they are or were a member, or have applied already.
  apply(member: string): Promise<string | null>
  // The digest, in hex, of the member's link a secret, in hex, is the
  // preimage of, or null where it is no link of theirs.
  linked(secret: string, member: string): Promise<string | null>
  // Whether the member has taken up their invitation.
  accepted(member: string): Promise<boolean>
  // Records the invitation taken up by a device's key, in hex, under its
  // label, on the verdict date, and returns the day.
  accept(member: string, key: string, label: string): Promise<string>
  // Makes an invited or active member active since the verdict date with
  // their shares, and returns that day, or null where the member is
  // neither.
  admit(member: string, shares: number): Promise<string | null>
  // Adds shares to what a member active on the verdict date holds, and
  // returns what they hold after, or null where they are not active.
  credit(member: string, shares: number): Promise<number | null>
  // Moves a member by a suspension, an exclusion or a withdrawal on the
  // verdict date, and returns the day, or null where there is no such
  // member.
  end(member: string, move: Ending): Promise<string | null>
  // Makes a member active again from the verdict date, and returns the
  // day, or null where there is no such member.
  reinstate(member: string): Promise<string | null>
}

// Opens the port on the transaction a write hands its state, so its
// statements run inside the notary's transaction.
export type Open = (tx: Db) => Members
