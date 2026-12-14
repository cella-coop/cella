export interface Rebill {
  expense: string
  project: string
}

// An expense's project, and the live projects it may be filed under.
export interface Filed {
  project: string | null
  title: string | null
  projects: { id: string; title: string }[]
}

// What a project's members spent for it, in cents, and each expense.
// What a project's members spent for it, approved and pending, per
// currency: never one sum of unlike ones.
export interface Spent {
  approved: { currency: string; amount: number }[]
  pending: { currency: string; amount: number }[]
  expenses: { id: string; label: string; day: string; currency: string; total: number; status: string }[]
}
