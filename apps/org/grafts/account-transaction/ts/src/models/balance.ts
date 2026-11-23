import type { Tone } from '@cella/org-ui'

// An account's debits, credits and signed balance, debit positive, in cents.
export interface Balance {
  debit: number
  credit: number
  balance: number
}

// A balance under zero wants a look.
export const balanceTone = (balance: number): Tone | undefined => (balance < 0 ? 'negative' : undefined)

// A line posted to an account, with its entry's date and label.
export interface Movement {
  id: string
  entry: string
  date: string
  label: string
  side: 'debit' | 'credit'
  cents: number
}

export interface Ledger extends Balance {
  movements: Movement[]
}

// An entry dated in a period of the books, with what it moved.
export interface Dated {
  id: string
  date: string
  label: string
  amount: number
}
