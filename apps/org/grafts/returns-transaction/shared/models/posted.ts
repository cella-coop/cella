// Where a distribution stands in the books: the entry that posted it, if
// it was distributed, its id null where its reader cannot read it,
// Restricted; and whether it waits on its posting.
export interface Posted {
  entry: { id: string | null } | null
  approved: boolean
  distributed: boolean
}
