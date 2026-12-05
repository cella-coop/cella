import { status } from './status.ts'

// A proposal: an idea its authors draft, revise and open for discussion,
// which a motion may adopt at one of its revisions, or its authors
// withdraw. Under consideration and not adopted are motion-proposal's to
// say, from the motions that weighed it.

// Its states, its lifecycle's, in order.
export type State = (typeof status.states)[number]['value']
export const states: State[] = status.states.map((s) => s.value)

// A proposal as the collection lists it: its latest revision's number,
// none for a draft never revised, and how many authors it has.
export interface Proposal {
  id: string
  title: string
  state: State
  circle: string
  created: string
  opened: string | null
  ended: string | null
  revision: number | null
  authors: number
}

export interface Named {
  person: string
  name: string
}

// A revision as its page shows it: its number and id, `p-3@2`, its day,
// what changed in its authors' words, its hash, and its text as the
// database canonicalised it.
export interface Revision {
  n: number
  id: string
  revised: string
  note: string
  hash: string
  canonical: unknown
}

// A proposal as its page reads it: who authors it, the circle it belongs
// to and the one that authors it jointly by name, its revisions newest
// first, whether the reader authors it, whom they may add as another
// author, whether its working text has moved on since its latest
// revision, and the motion that adopted it.
export interface Page extends Proposal {
  joint: string | null
  jointName: string | null
  circleName: string
  names: Named[]
  revisions: Revision[]
  authoring: boolean
  addable: { value: string; label: string }[]
  moved: boolean
  motion: string | null
  adopted: number | null
}

export interface Draft {
  title: string
  // The circle it belongs to, the assembly where it names none.
  circle?: string
  // The circle that authors it jointly, if any.
  joint?: string
}

export interface Drafted {
  proposal: string
  circle: string
  joint: string | null
  created: string
}

export interface Revise {
  proposal: string
  note: string
}

export interface Revised {
  proposal: string
  circle: string
  // The revision's number, or none where the proposal has no text yet.
  revision: number | null
  hash: string | null
}

// Publishing a draft, or withdrawing a proposal.
export interface Change {
  proposal: string
}

export interface Published {
  proposal: string
  circle: string
  opened: string | null
}

export interface Withdrawn {
  proposal: string
  circle: string
  ended: string | null
}

export interface AddAuthor {
  proposal: string
  person: string
}

export interface Added {
  proposal: string
  circle: string
  person: string
  joined: string | null
}

// A motion's adoption of a proposal at a revision, citing it.
export interface Adopt {
  proposal: string
  revision: number
  motion: string
}

export interface Adopted {
  proposal: string
  circle: string
  revision: number
  motion: string
  adopted: string | null
}
