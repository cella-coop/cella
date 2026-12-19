export interface Named {
  id: string
  name: string
}

// Whom a project is for, and the clients it may be linked to: the
// contacts holding the client role, archived ones left out. A contact
// its reader cannot read is Restricted, its id and name null.
export interface For {
  contact: { id: string | null; name: string | null } | null
  contacts: Named[]
}

// A project a contact commissioned; one its reader cannot read is
// Restricted, every field null.
export interface Commissioned {
  id: string | null
  title: string | null
  started: string | null
  due: string | null
  budget: number | null
}
