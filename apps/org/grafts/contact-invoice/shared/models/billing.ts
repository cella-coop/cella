// Whom an invoice bills, and the clients it may be linked to: the
// contacts holding the client role, archived ones left out. A contact
// its reader cannot read is Restricted, its id and name null.
export interface Billed {
  contact: { id: string | null; name: string | null } | null
  contacts: { id: string; name: string }[]
}

// An invoice a contact is billed by, amounts in its currency's minor
// units; one its reader cannot read is Restricted, every field null.
export interface Bill {
  id: string | null
  label: string | null
  issued: string | null
  currency: string | null
  total: number | null
  owed: number | null
  state: string | null
}

// What a contact owes and is owed back, from its invoices' standing, per
// currency, each amount its minor units as text.
export interface Owing {
  owed: { currency: string; amount: string }[]
  credit: { currency: string; amount: string }[]
}
