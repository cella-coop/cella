import type { Terms } from './terms.ts'

// What a portion of the work share divides by.
export type Measure = 'salary' | 'hours' | 'equal'

// A worker's part of a year's work share, in all and by basis, in cents.
export interface Statement {
  id: string
  distribution: string
  year: number
  worker: string
  // Its distribution's currency, which its amounts are minor units of.
  currency: string
  // None where erasure redacted the parts it sums.
  amount: number | null
  salary: number | null
  hours: number | null
  equal: number | null
}

// One basis of a worker's part: what it divides by for them (minor units
// paid, minutes worked, one equal part), the weight of the basis in the
// terms, the whole portion it divides and their part of it.
export interface Line {
  id: Measure
  basis: Measure
  // Null where erasure redacted it, as it may the part.
  quantity: number | null
  // The currency a quantity by pay was paid in, which need not be the
  // distribution's; none for minutes or a part.
  paid_in: string | null
  weight: number
  portion: number
  amount: number | null
}

export interface Sheet extends Statement {
  approved: string | null
  distributed: string | null
  terms: Terms | null
  lines: Line[]
}
