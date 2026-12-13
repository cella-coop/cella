import type { Db } from '@cella/org-db'
import type { Stance } from '@cella/org-motion/models'

// A ballot as it is kept: the receipt its member is given, and whether
// its motion's ballot is secret.
export interface Kept {
  receipt: string
  secret: boolean
}

// A proposal a passing motion adopts, at the revision it weighs.
export interface Adopting {
  proposal: string
  revision: number
}

// What motion-proposal's handlers need of storage, said by what the
// graft does and never by how a system does it (architecture.md, "Ports
// and drivers"). Its pg driver, `drivers/pg/weighing.ts`, implements it.
export interface Weighing {
  // Keeps a member's ballot on a motion, received on the verdict date in
  // the motion's circle; none where there is no such motion.
  cast(motion: string, member: string, marks: Record<string, number>): Promise<Kept | undefined>
  // The stance a member's ballot gives on a motion.
  stance(motion: string, member: string, marks: Record<string, number>): Promise<Stance>
  // Copies a choice policy's values into the choices they make.
  choose(policy: string): Promise<void>
  // Whether the policy is a rule marking a value the choices read.
  reads(policy: string): Promise<boolean>
  // The circle a motion sits in, none where there is no such motion.
  circleOf(motion: string): Promise<string | undefined>
  // Has a motion weigh a proposal at a revision, on the verdict date: the
  // day it is weighed, or none where it is weighed already.
  consider(circle: string, motion: string, proposal: string, revision: number): Promise<string | undefined>
  // The proposals a closed, passing motion adopts, in the order its
  // actions name them.
  adopting(motion: string): Promise<Adopting[]>
}

// Opens the port on a connection or a write's transaction, so its
// statements run where the handler runs.
export type Open = (tx: Db) => Weighing
