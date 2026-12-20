// Which project an invoice bills, and the projects it may name. A
// project its reader cannot read is Restricted, its id and title null.
export interface Charged {
  project: { id: string | null; title: string | null } | null
  projects: { id: string; title: string }[]
}

// An invoice of a project's, amounts in cents; one its reader cannot
// read is Restricted, every field null.
export interface Billed {
  id: string | null
  label: string | null
  issued: string | null
  // Its currency, which its net is in.
  currency: string | null
  net: number | null
  voided: string | null
}

// A project's invoices, and what they invoiced net of voids, per
// currency: the port's, every invoice charged to it, or, where the port
// cannot answer, of the invoices its reader reads.
export interface Invoiced {
  invoices: Billed[]
  nets: { currency: string; amount: number }[]
}
