// A line an invoice's event posted to the journal, in cents. An entry its
// reader cannot read is Restricted: one row, its event alone, its id,
// day, account, side and amount null.
export interface Posted {
  id: string | null
  entry: string | null
  event: 'issue' | 'payment' | 'void'
  date: string | null
  account: string | null
  side: 'debit' | 'credit' | null
  cents: number | null
}

// What a journal entry posts of an invoice, as the entry's page shows it: the
// invoice and its event. One its reader cannot read is Restricted: its event
// alone, its id null.
export interface Entered {
  invoice: string | null
  event: 'issue' | 'payment' | 'void'
}
