// Whom an invoice bills, and the clients it may be linked to: the
// contacts holding the client role, archived ones left out.
export interface Billed {
  contact: { id: string; name: string } | null
  contacts: { id: string; name: string }[]
}

// An invoice a contact is billed by, amounts in its currency's minor units.
export interface Bill {
  id: string
  label: string
  issued: string
  currency: string
  total: number
  owed: number
  state: string
}

// What a contact owes and is owed back, from its invoices' standing, per
// currency, each amount its minor units as text.
export interface Owing {
  owed: { currency: string; amount: string }[]
  credit: { currency: string; amount: string }[]
}
