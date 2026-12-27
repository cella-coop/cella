import type { Db } from '@cella/org-db'
import type { Ballot, Stance } from '../../shared/models/motion.ts'
import type { Started } from '../../shared/models/templates/index.ts'
import type { BallotRow, Evolved, MessageRow, MotionRow, OptionRow, VoteRow } from '../../shared/models/evolve.ts'

// Who writes, and the write's verdict date, as the notary reads them.
export interface By {
  actor: string
  today: string
}

// What a proposal needs before evolve makes it: the year's next number,
// read under the lock on the numbering, the procedure it names with its
// method and ballot, null where the coop has no such procedure, and who
// writes when, its proposer.
export interface Numbered {
  motion: string
  procedure: { method: string; ballot: Ballot } | null
  by: By
}

// What a stance, a message, a close, an adoption and an end read inside
// their transaction, beside the motion they loaded as their reader: the
// coop's procedures by their methods, as evolve holds them, the write's
// receipt, and who writes when.
export interface Reading {
  procedures: Map<string, string>
  receipt: number
  by: By
}

// What a proposal about a circle is judged by before anything is
// proposed: the circle that decides it, the names its title says, the
// open books rule standing, and what is wrong with it, by field.
export interface Decision {
  decider: string | null
  name: string
  grantee: string | null
  mandate: string | null
  standing: string | null
  flaw: string | null
  field: string | null
}

// The proposal about a circle `decide` judges, by the values the form
// typed: the role or circle a grant names, the policy changed, revoked or
// withheld, the grant as `motion.decider` reads it, its wording, its days
// and the circle named as its issuer.
export interface Asked {
  circle: string
  kind: string
  role: string | null
  policy: string | null
  grant: string | null
  wording: string | null
  from: string | null
  grantee: string | null
  issuer: string | null
  deadline: string | null
  until: string | null
}

// What motion's handlers need of storage, said by what the feat does and
// never by how a system does it (architecture/package.md, "Ports and drivers, laid out").
// Its pg driver, `drivers/pg/motions.ts`, implements it.
export interface Motions {
  // Takes the lock on the numbering of motions, so two proposals at once
  // take two numbers.
  lock(): Promise<void>
  // Reads the year's next number on the verdict date and the procedure
  // named, with who writes when, the proposer as the reader.
  number(procedure: string): Promise<Numbered>
  // Reads the motion named as evolve holds it, with its options, its
  // actions and the message `reply` names on it, each personal value
  // uncommitted, as the
  // connection it is opened on reads: opened on the reader's, before the
  // write's transaction, null where there is no such motion or its reader
  // cannot read it. It holds the built-in procedures alone; `reading`
  // reads the coop's.
  load(motion: string, reply?: number | null): Promise<Evolved | null>
  // The procedures, the write's receipt and who writes when, as the
  // write's transaction reads them.
  reading(): Promise<Reading>
  // How many entries the log holds, as the write's transaction reads
  // it: none before the founding.
  logged(): Promise<number>
  // Who a motion's roll holds, as its proposal fixed it.
  roll(motion: string): Promise<string[]>
  // The policies the register holds as adopted by a motion, each by its
  // action's number, in that order.
  adopted(motion: string): Promise<{ policy: string; n: number }[]>
  // Appends a proposed motion as evolve made it, with its proposer's
  // words, and its actions, and the template it is proposed from, if
  // any; false where its number was taken since it was read.
  propose(next: MotionRow, words: { title: string; body: string }, template?: Started): Promise<boolean>
  // Records an option as evolve made it, its proposer's words, the
  // attachment it names already stored.
  offer(option: OptionRow, words: string): Promise<void>
  // Records a motion's action `n`, of the option it belongs to or none.
  act(motion: string, n: number, kind: string, args: Record<string, unknown>, option: number | null): Promise<void>
  // Fixes a motion's roll, those its procedure calls (`motion.fix`).
  fix(motion: string): Promise<void>
  // Appends a stance as evolve gave it, the member's stance itself, only
  // where its motion is still open; false where another write closed it
  // since it was loaded.
  vote(next: VoteRow, stance: Stance): Promise<boolean>
  // Appends a ranked ballot as evolve cast it, the member's ranks
  // themselves, only where its motion is still open; false where another
  // write closed it since it was loaded.
  cast(next: BallotRow, ranks: Record<string, number>): Promise<boolean>
  // The stance a member's ranked ballot gives on a motion
  // (`motion.ballot_stance`).
  stance(motion: string, member: string, ranks: Record<string, number>): Promise<Stance>
  // Appends a message as evolve posted it, its text itself, only where
  // its motion is still open, and returns the handles and documents its
  // text names; null where another write closed it since it was loaded.
  post(next: MessageRow, body: string): Promise<{ mentions: string[]; links: string[] } | null>
  // Appends a close as evolve made it, its closed day and cutoff, only
  // where the motion is still open; false where another write closed it
  // since it was loaded.
  close(next: MotionRow): Promise<boolean>
  // Counts a motion's roll, the people of it whose seat counts that day
  // (`motion.count`).
  count(motion: string): Promise<void>
  // What keeps a policy from replacing the one it names on the day it
  // applies, `motion.replacement_flaw`'s reason, or null.
  replacing(circle: string, kind: string, replaces: string | null, applies: string, by: string): Promise<string | null>
  // Copies a procedure policy's values into the procedure it makes
  // (`motion.procedure_from`).
  procedure(policy: string): Promise<void>
  // Keeps who counted on the motion that adopted a policy with core's
  // circles (`motion.elect`).
  elect(policy: string): Promise<void>
  // The hash, in hex, of a policy's wordings.
  hash(policy: string): Promise<string>
  // The circle that decides a proposal about a circle, and what is wrong
  // with it (`motion.decider`, `motion.grant_flaw`,
  // `motion.withhold_flaw`); null where there is no such circle.
  decide(asked: Asked): Promise<Decision | null>
}

// Opens the port on a connection: on the reader's for a load and for
// `decide`, which read as they do, and on the transaction a write hands
// its state for the rest, so its statements run inside the notary's
// transaction.
export type Open = (tx: Db) => Motions
