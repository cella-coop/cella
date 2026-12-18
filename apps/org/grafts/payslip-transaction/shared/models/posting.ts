// An entry a pay run posted. One its reader cannot read is Restricted,
// its event alone, its id and day null.
export interface Posted {
  id: string | null
  entry: string | null
  event: 'accrual' | 'payment' | 'carried'
  date: string | null
}
