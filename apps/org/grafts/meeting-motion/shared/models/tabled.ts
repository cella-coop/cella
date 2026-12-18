import type { Summary } from '@cella/org-motion/models'
import type { Add, Added } from '@cella/org-meeting/models'

// An agenda item that tables a motion, and the motion as its reader
// reads it, where it stands: open until its deadline, or closed. A
// motion they do not read is none: Restricted, by its item alone.
export interface Tabled {
  id: string
  n: number
  title: string
  motion: { id: string; title: string; circle: string; deadline: string; closed: string | null } | null
}


// The graft's data on a meeting's page: the items that table motions,
// the motions it may table, and whether its
// agenda is still open.
export interface OnMeeting {
  tabled: Tabled[]
  motions: Summary[]
  open: boolean
}

// A meeting a motion is tabled at, as the motion's page lists it; one
// its reader cannot read is Restricted, every field null.
export interface Sitting {
  meeting: string | null
  title: string | null
  at: string | null
  status: string | null
}

// An item added to the agenda with the motion it tables, and what
// adding it did.
export interface Table extends Add {
  motion: string
}

export interface Put extends Added {
  motion: string
}
