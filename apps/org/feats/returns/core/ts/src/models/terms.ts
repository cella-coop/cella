import type { Tone } from '@cella/org-ui'

export type Basis = 'salary' | 'hours' | 'equal' | 'mix'

// How each basis divides the work share, as the shell says it.
export const divides: Record<Basis, string> = { salary: 'by pay', hours: 'by time worked', equal: 'in equal parts', mix: 'by a mix' }

// Terms governing this year stand out, positive; those still to govern
// or already replaced are at rest.
export const termsTone = (state: string): Tone => (state === 'governing' ? 'positive' : 'neutral')

// Terms adopted are positive; still drafted, accent, awaiting it.
export const adoptedTone = (adopted: unknown): Tone => (adopted ? 'positive' : 'accent')

// The statutes' terms for each year's work share: the weights, in
// percent, by which it divides among the workers by pay, by time worked
// and in equal parts, which add up to 100, and the percent of an
// associate's part employed in shares of the capital, and the highest
// rate of interest they pay on the capital (loi n° 47-1775, art. 14).
// They are copied from the rule the members adopted (`policy`), and
// govern from the fiscal year it applies in, until later terms do.
export interface Terms {
  id: string
  policy: string
  from: number
  salary: number
  hours: number
  equal: number
  capital: number
  interest: number
  adopted: string
  basis: Basis
}

// The work share rule a passed motion adopted, whose values the terms
// copy.
export interface Adopt {
  policy: string
  motion: string
}

export interface Adopted extends Adopt {
  terms: string
  adopted: string
}
