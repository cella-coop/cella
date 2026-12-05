import type { Db } from '@cella/org-db'
import type { Ballot, Carried, Proposed, Stance } from '../../shared/models/motion.ts'

// A motion to make, as its proposal names it, with the procedure it is
// decided by.
export interface Made {
  circle: string
  title: string
  procedure: string
  deadline: string
  body: string
  ballot: Ballot | null
  author: string | null
}

// The policy action a motion carries, as its circle adopts it, and the
// verdict date.
export interface Adoptable {
  circle: string
  args: Record<string, string>
  today: string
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
// never by how a system does it (architecture.md, "Ports and drivers").
// Its pg driver, `drivers/pg/motions.ts`, implements it.
export interface Motions {
  // Takes the lock on the numbering of motions, so two proposals at once
  // take two numbers.
  lock(): Promise<void>
  // Proposes a motion on the verdict date, numbered the year's next, as
  // the reader, by its procedure's method and ballot, or the one it names;
  // null where the coop has no such procedure.
  propose(motion: Made): Promise<(Proposed & { proposer: string }) | null>
  // Records a motion's action `n`.
  act(motion: string, n: number, action: Carried): Promise<void>
  // Fixes a motion's roll, those its procedure calls (`motion.fix`).
  fix(motion: string): Promise<void>
  // Records a member's stance, received now, and returns its receipt and
  // whether the motion's ballot is secret.
  vote(motion: string, member: string, stance: Stance): Promise<{ receipt: string; secret: boolean }>
  // Closes a motion on the verdict date at the receipt now, and returns the
  // day and the cutoff, or null where there is no such motion.
  close(motion: string): Promise<{ closed: string; cutoff: string } | null>
  // Counts a motion's roll, the people of it whose seat counts that day
  // (`motion.count`).
  count(motion: string): Promise<void>
  // Posts a message on a motion, received now, on the verdict date, and
  // returns its receipt and the handles and documents its text names.
  post(motion: string, member: string, reply: number | null, body: string): Promise<{ message: string; mentions: string[]; links: string[] }>
  // The policy action `n` of a motion carries, its circle and the verdict
  // date, or null where it carries none.
  carried(motion: string, n: number): Promise<Adoptable | null>
  // What keeps a policy from replacing the one it names on the day it
  // applies, `motion.replacement_flaw`'s reason, or null.
  replacing(circle: string, kind: string, replaces: string | null, applies: string, by: string): Promise<string | null>
  // Copies a procedure policy's values into the procedure it makes
  // (`motion.procedure_from`).
  procedure(policy: string): Promise<void>
  // The hash, in hex, of a policy's wordings.
  hash(policy: string): Promise<string>
  // The policy the end action `n` of a motion ends, or null where it
  // carries none.
  ended(motion: string, n: number): Promise<string | null>
  // The circle that decides a proposal about a circle, and what is wrong
  // with it (`motion.decider`, `motion.grant_flaw`,
  // `motion.withhold_flaw`); null where there is no such circle.
  decide(asked: Asked): Promise<Decision | null>
}

// Opens the port on the transaction a write hands its state, or on the
// reader's connection for `decide`, so its statements run inside the
// notary's transaction.
export type Open = (tx: Db) => Motions
