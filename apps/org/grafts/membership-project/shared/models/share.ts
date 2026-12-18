// A share granted from a project's budget, in cents.
export interface Granted {
  id: string
  member: string
  name: string
  amount: number
  granted: string
}

// Who runs the project, its lead or one of its members: an active
// member, by address and name; one its reader cannot read is
// Restricted, their address and name null.
export interface Placed {
  address: string | null
  name: string | null
}

// A project's pot: its budget, what was shared from it and what is left,
// with the shares and the members one may go to; and its project members, the lead
// and the rest, independent of who edits the project, with the active
// members one may set either from.
export interface Pot {
  budget: number | null
  shared: number
  remaining: number | null
  shares: Granted[]
  members: { address: string; name: string }[]
  archived: boolean
  lead: Placed | null
  placed: Placed[]
}

// A member's shares, across projects.
export interface Held {
  id: string
  project: string
  title: string
  amount: number
  granted: string
}
