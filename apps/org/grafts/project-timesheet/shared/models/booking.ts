import type { Spans } from '@cella/org-circle/models'

// A project's time: its hours, billable hours and what they spent of its
// budget, in cents, none where they are withheld from its reader or the
// port could not say, and why; by member and entry by entry. Its members
// are of the entries its reader reads; an entry they cannot read is
// Restricted, every field null.
export interface Time {
  hours: string | null
  billable: string | null
  spent: number | null
  withheld: boolean
  failed: string | null
  hourly: number | null
  members: { id: string; member: string; hours: number; billable: number }[]
  entries: { id: string | null; member: string | null; day: string | null; hours: number | null; billable: boolean | null }[]
  today: string
  archived: boolean
  // The circle the project is worked for, which its form offers first
  // where the acting member sat in it that day.
  circle: string | null
  // Every circle the acting member has sat in, with its seats' spans, from
  // which the form offers those of the day its entry names.
  seats: Spans[]
}

// What each project's time spent, by project.
export interface Burn {
  hours: number
  used: number
}
