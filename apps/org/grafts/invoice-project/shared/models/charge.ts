// Which project an invoice bills, and the projects it may name.
export interface Charged {
  project: { id: string; title: string } | null
  projects: { id: string; title: string }[]
}

// An invoice of a project's, amounts in cents.
export interface Billed {
  id: string
  label: string
  issued: string
  // Its currency, which its net is in.
  currency: string
  net: number
  voided: string | null
}

// A project's invoices, and what they invoiced net of voids, per currency.
export interface Invoiced {
  invoices: Billed[]
  nets: { currency: string; amount: number }[]
}
