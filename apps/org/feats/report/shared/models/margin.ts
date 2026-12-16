import type { Tone } from '@cella/org-ui'

// What a project is watched for: its budget spent past the threshold while
// under way, its spend forecast over its budget, or a thin margin.
export type Watch = 'on track' | 'budget spent' | 'over budget' | 'thin margin'

// A project's watch, its own tone: on track positive, archived at rest,
// over budget negative, the rest warning.
export const watchTone: Record<Watch | 'archived', Tone> = { 'on track': 'positive', 'budget spent': 'warning', 'over budget': 'negative', 'thin margin': 'warning', archived: 'neutral' }

// A margin under zero is negative; else at rest.
export const marginTone = (margin: number): Tone => (margin < 0 ? 'negative' : 'neutral')

// Any project watched wants a look.
export const watchedTone = (watched: number): Tone => (watched ? 'warning' : 'positive')

// A project's margin on the scope's day, in cents: what it invoiced less
// what its time cost and its approved expenses, that margin as a percent
// of what it invoiced; its budget burn, the spend forecast at completion
// and the margin forecast at completion (`landing`); and whether it is
// watched, `archived` once it is.
export interface Margin {
  project: string
  title: string
  invoiced: number
  cost: number
  expenses: number
  margin: number
  percent: number | null
  budget: number | null
  spent: number
  burn: number | null
  forecast: number | null
  landing: number | null
  watch: Watch | 'archived'
}

// The margins on a day, and the threshold in force on it, each percent in
// hundredths of a percent, as `decimal` reads it: 9000 for 90 %.
export interface Margins {
  day: string
  threshold: { burn: number; margin: number } | null
  projects: Margin[]
}
