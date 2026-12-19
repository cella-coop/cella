export interface Person {
  address: string
  name: string
}

// Who does a task, and whom it may go to. An assignee its reader cannot
// read is Restricted, their address and name null.
export interface Assigned {
  assignee: { address: string | null; name: string | null } | null
  members: Person[]
}
