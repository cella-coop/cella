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
