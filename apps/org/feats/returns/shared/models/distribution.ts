import type { Tone } from '@cella/org-ui'
import type { Basis } from './terms.ts'

export const kinds = ['work', 'legal', 'development', 'interest'] as const
export type Kind = (typeof kinds)[number]

// A year's distribution of its surplus, as the statutes split it: drafted,
// approved by the assembly, then distributed.
export interface Distribution {
  id: string
  year: number
  // The currency its surplus and parts are in, as minor units.
  currency: string
  surplus: number
  basis: Basis
  approved: string | null
  distributed: string | null
  work: number
  legal: number
  development: number
  interest: number
}

export interface Share {
  id: string
  kind: Kind
  percent: number
  amount: number
}

export interface Detail extends Distribution {
  shares: Share[]
}

// Where a distribution stands in its lifecycle.
export const stage = (d: Pick<Distribution, 'approved' | 'distributed'>) =>
  d.distributed ? 'distributed' : d.approved ? 'approved' : 'draft'

// Its stage's tone: drafted neutral, approved accent until it is
// distributed, positive once it is.
export const stageTone: Record<ReturnType<typeof stage>, Tone> = { draft: 'neutral', approved: 'accent', distributed: 'positive' }

// The assembly's motion approving a year's split, which the motion it
// cites must have passed.
export interface Approve {
  distribution: string
  motion: string
}

export interface Approved extends Approve {
  approved: string
  // The currency its parts are in, its split's.
  currency: string
}

// Distributing an approved split: posting it, citing the motion that
// approved it, which the distribution follows.
export interface Distribute {
  distribution: string
  motion: string
}

export interface Distributed extends Distribute {
  distributed: string
  year: number
  // Its surplus, in the minor units of its currency.
  surplus: number
  currency: string
}

// A year's split drafted for the assembly to approve: its surplus in
// cents, and each share's percent of it in hundredths, which add up to
// the whole. A share of nothing is left out.
export interface Draft {
  year: number
  surplus: number
  // The surplus's currency, which must be the one the year was first
  // drafted in; the coop's base for a first draft naming none.
  currency?: string | null
  work: number
  legal: number
  development: number
  interest: number
}

export interface Drafted extends Draft {
  distribution: string
  // The split's currency, the coop's base unless it says otherwise.
  currency: string
  // The distribution's owning circle.
  circle: string
}
