import type { Tone } from '@cella/org-ui'
import type { Line, Stacked, Taxed } from '@cella/org-vat'
import { status } from './status.ts'

// In the lifecycle's order.
export type Status = (typeof status.states)[number]['value']
export const statuses: Status[] = status.states.map((s) => s.value)

// What a bill may be charged to: accounts of class 6 of the French chart,
// by code.
export const categories = [
  { code: '606', label: 'Supplies' },
  { code: '613', label: 'Rent and hire' },
  { code: '626', label: 'Post, telecoms and software' },
  { code: '6251', label: 'Travel' },
  { code: '6257', label: 'Receptions' },
] as const

// A bill as the collection lists it, amounts in cents; `standing` is its
// status, or overdue where it is past due and not paid.
export interface Listed {
  id: string
  supplier: string
  reference: string
  issued: string
  due: string
  label: string
  category: string
  // The currency its figures are in, as minor units.
  currency: string
  net: number
  vat: number | null
  total: number
  status: Status
  standing: Status | 'overdue'
  recorded: string
  recorder: string
  approved: string | null
  approver: string | null
  paid: string | null
}

// A bill's standing is its status, drawn by its lifecycle, but overdue,
// which wants attention.
export const overdue = (s: Listed['standing']): Tone | undefined => (s === 'overdue' ? 'warning' : undefined)

export interface Lined {
  id: string
  n: number
  description: string
  quantity: string
  unit_price: number
  amount: number
  vat_rate: string
  // Each levy stacked on its VAT, by its key, and its rate in percent.
  stacked: { levy: string; rate: string }[]
}

export interface Detail extends Listed {
  lines: Lined[]
  // Its tax by levy and rate, the VAT first, each levy with the name it
  // prints.
  taxed: (Taxed & { name: string })[]
}

// What recording a bill offers: the suppliers already billing the coop,
// the day, and the levies a line bears.
export interface Recording {
  suppliers: string[]
  today: string
  // The levies the coop's jurisdiction taxes a line with, the VAT first,
  // each by its key, the name a form labels it by and its standard rate.
  levies: { levy: string; name: string; standard: string }[]
}

// A supplier's bill as it comes, to record.
export interface Incoming {
  supplier: string
  // The supplier's own number for the bill.
  reference: string
  // YYYY-MM-DD, the date the bill bears.
  issued: string
  // YYYY-MM-DD; thirty days after `issued` when absent.
  due?: string
  label: string
  category: string
  lines: Line[]
  // Each levy its jurisdiction stacks on a line's VAT that the line bears,
  // Quebec's QST beside the GST, by the line's number from 1; a line bears
  // none it is not named for.
  stacked?: Stacked[]
  // The circle whose purchase it is, by id; the root's, the assembly's,
  // when none is named.
  circle?: string | null
}

// The bill as recorded: its currency, and its amounts in that currency's
// minor units.
export interface Recorded {
  bill: string
  circle: string
  currency: string
  net: number
  vat: number | null
  total: number
  // True when the supplier's reference was already recorded: nothing new
  // was recorded.
  merged: boolean
}

export interface Act {
  bill: string
}

// An approval or a payment, for the bill's whole total in its currency, on
// its day.
export interface Acted {
  bill: string
  circle: string
  currency: string
  amount: number
  day: string
}
