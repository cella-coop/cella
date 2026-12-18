import type { Canon } from '@cella/org-body/models'

// A record of the other end its reader cannot read: Restricted, every
// field null.
export type Restricted<T> = { [K in keyof T]: null }

// A meeting as a document's page names the one it minutes.
export interface Summary {
  id: string
  title: string
  circle: string
  at: string
  status: string
}

// A meeting's minutes: the document, its draft read from its canonical
// form, its latest version and the version adopted, if any.
export interface Minutes {
  document: string
  title: string
  draft: Canon
  versions: number
  latest: string | null
  adopted: string | null
}

// The graft's data on a meeting's page: its minutes, if begun, Restricted
// where they are kept in a document its reader cannot read, and whether
// they may still be begun.
export interface OnMeeting {
  minutes: Minutes | Restricted<Minutes> | null
  cancelled: boolean
}

// The graft's data on a document's page: the meeting it minutes, if any,
// Restricted where its reader cannot read it.
export interface OnDocument {
  of: Summary | Restricted<Summary> | null
}

export interface Minute {
  meeting: string
}

export interface Minuted {
  meeting: string
  circle: string
  minuted: string
  document: string
  // The opening update's digest, when this write began the minutes.
  digest: string | null
}
