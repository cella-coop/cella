export const statuses = ['present', 'excused', 'absent'] as const
export type Status = (typeof statuses)[number]

// A member's mark at a meeting, by whom and when; of a member its
// reader cannot read, Restricted: its member, name and who marked it null.
export interface Mark {
  member: string | null
  name: string | null
  status: Status
  marked: string | null
  by: string | null
}

// A member marks their own attendance; the minutes' keeper records
// anyone's.
export interface Attend {
  meeting: string
  member: string
  status: Status
}

// A meeting a member was marked at, as their page lists it; one its
// reader cannot read is Restricted, its id, title and time null.
export interface Attended {
  meeting: string | null
  title: string | null
  at: string | null
  status: Status
}
