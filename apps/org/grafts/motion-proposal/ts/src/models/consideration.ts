import type { Choice } from './ballot.ts'
import type { Canon } from '@cella/org-body/models'

// Where a proposal a motion weighed stands by it: weighed while the
// motion is open, then adopted by it, or not adopted, back to open and
// revisable for a later motion.
export const outcomes = ['weighing', 'adopted', 'not adopted'] as const
export type Outcome = (typeof outcomes)[number]

// A proposal a motion weighs, at the revision it weighs: whether the
// motion adopts it or weighs it beside the one it adopts, and where it
// stands by the motion.
export interface Weighed {
  id: string
  motion: string
  proposal: string
  revision: number
  title: string | null
  adopts: boolean
  outcome: Outcome
  considered: string
}

// A proposal a motion weighs as the motion's page shows it: its text at
// that revision, what changed in it, and its latest revision, which may
// have moved on.
export interface Weighing extends Weighed {
  note: string
  revised: string
  canonical: Canon | null
  latest: number | null
}

// The graft's data on a motion's page: the proposals it weighs, the
// adopted one first, and, while what it weighs is still open, the
// proposals another may weigh beside them, which the reader may add.
export interface OnMotion {
  weighed: Weighing[]
  offered: { value: string; label: string }[]
  open: boolean
  choice: Choice | null
}

// A motion that weighed a proposal, as the proposal's page shows it.
export interface Weigher extends Weighed {
  motionTitle: string
  deadline: string
  closed: string | null
}

// The graft's data on a proposal's page: every motion that weighed it,
// newest first.
export interface OnProposal {
  weighed: Weigher[]
}

export interface Consider {
  motion: string
  proposal: string
  revision: number
}

export interface Considered {
  motion: string
  proposal: string
  revision: number
  circle: string
  considered: string
}
