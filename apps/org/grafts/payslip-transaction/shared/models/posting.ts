// An entry a pay run posted. One its reader cannot read is Restricted,
// its event alone, its id and day null.
export interface Posted {
  id: string | null
  entry: string | null
  event: 'accrual' | 'payment' | 'carried'
  date: string | null
}

// What a journal entry posts of a pay run, as the entry's page shows it:
// the run's month and its event. One its reader cannot read is
// Restricted: its event alone, its month null.
export interface Entered {
  month: string | null
  event: 'accrual' | 'payment' | 'carried'
}
