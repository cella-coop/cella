// A GOBL invoice, `bill/invoice`, as much of it as cella writes and reads:
// each name is GOBL's own, so a document this library writes is a GOBL
// document, and one GOBL wrote reads here where it keeps to these parts.
// Every amount, quantity and percentage is a decimal string, as GOBL
// writes them.

export const schema = 'https://gobl.org/draft-0/bill/invoice'

// A party's address. GOBL splits it into parts; cella keeps an address as
// its lines, which a codec maps to and from these.
export interface Address {
  street?: string
  street_extra?: string
  locality?: string
  code?: string
  country?: string
}

// A tax identity: the country that issued it and its code, without the
// country's prefix, `FR` and `12123456789`.
export interface TaxId {
  country: string
  code?: string
}

// Another identity a party is known by, such as France's SIREN.
export interface Identity {
  type?: string
  code: string
}

// Where a party receives documents: on Peppol, its participant
// identifier's scheme, `0192` for Norway's organisation numbers, and its
// code.
export interface Inbox {
  key?: string
  scheme?: string
  code: string
}

export interface Party {
  name: string
  tax_id?: TaxId
  identities?: Identity[]
  addresses?: Address[]
  inboxes?: Inbox[]
}

export interface Tax {
  cat: string
  percent?: string
}

export interface Item {
  name: string
  price: string
}

export interface Line {
  i: number
  quantity: string
  item: Item
  sum: string
  taxes?: Tax[]
  total: string
}

export interface DueDate {
  date: string
  amount?: string
  percent?: string
}

export interface Payment {
  terms?: { due_dates?: DueDate[] }
}

export interface Rate {
  base: string
  percent?: string
  amount: string
}

export interface Category {
  code: string
  rates: Rate[]
  amount: string
}

export interface Totals {
  sum: string
  total: string
  taxes?: { categories: Category[]; sum: string }
  tax?: string
  total_with_tax: string
  payable: string
}

export interface Note {
  key?: string
  text: string
}

export interface Invoice {
  $schema: typeof schema
  type: 'standard' | 'credit-note'
  series?: string
  code: string
  issue_date: string
  currency: string
  supplier: Party
  customer?: Party
  lines: Line[]
  payment?: Payment
  totals: Totals
  notes?: Note[]
}
