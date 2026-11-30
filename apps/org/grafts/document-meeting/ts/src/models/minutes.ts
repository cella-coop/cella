import type { Canon } from '@cella/org-body/models'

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

// The graft's data on a meeting's page: its minutes, if begun, whether
// they may still be.
export interface OnMeeting {
  minutes: Minutes | null
  cancelled: boolean
}

// The graft's data on a document's page: the meeting it minutes, if any.
export interface OnDocument {
  of: Summary | null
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
