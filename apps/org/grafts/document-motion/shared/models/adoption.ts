import type { Canon } from '@cella/org-body/models'

// A document a motion asks to adopt, named by its canonical hash, the
// version the proposer read it in, and the day it was adopted, once it
// was.
export interface Asked {
  id: string
  motion: string
  title: string
  document: string
  version: string
  hash: string
  adopted: string | null
}


// What a motion asks to adopt, as its page shows it: the version in
// full, as the database canonicalised it, and the version now adopted,
// which it would replace.
export interface Adopting extends Asked {
  name: string
  canonical: Canon
  current: string | null
}

// The graft's data on a motion's page, with the documents its
// discussion links, by the reference each message gives.
export interface OnMotion {
  adopting: Adopting[]
  linked: Record<string, { document: string; title: string }>
  // Each option linking a document, by its number: the version it pins,
  // and the document by its id and title as its reader reads it, both
  // null where they read none of its circle, Restricted.
  pinned: Pinned[]
}

export interface Pinned {
  n: number
  version: string
  document: string | null
  title: string | null
}

// The graft's data on a document's page: the motions adopting it.
export interface OnDocument {
  asked: Asked[]
}
