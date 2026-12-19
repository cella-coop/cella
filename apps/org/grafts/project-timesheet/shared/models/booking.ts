// A project's time: its hours, billable hours and what they spent of its
// budget, in cents, by member and entry by entry. Its members are of the
// entries its reader reads; an entry they cannot read is Restricted,
// every field null.
export interface Time {
  hours: string
  billable: string
  spent: number
  hourly: number | null
  members: { id: string; member: string; hours: number; billable: number }[]
  entries: { id: string | null; member: string | null; day: string | null; hours: number | null; billable: boolean | null }[]
  today: string
  archived: boolean
  // The circles the acting member may log time on it for, the project's
  // first where they sit in it.
  circles: { id: string; name: string }[]
}

// What each project's time spent, by project.
export interface Burn {
  hours: number
  used: number
}
