export interface Rebill {
  expense: string
  project: string
}

// An expense's project, and the live projects it may be filed under. A
// project its reader cannot read is Restricted: `restricted`, its id and
// title null; an expense under none, the coop's own, is not.
export interface Filed {
  project: string | null
  title: string | null
  restricted: boolean
  projects: { id: string; title: string }[]
}

// What a project's members spent for it, approved and pending, per
// currency: never one sum of unlike ones; whether the totals are withheld
// from its reader, or why the port could not say, as a server with no
// analytics shell; and each expense, amounts in its currency's minor
// units, one its reader cannot read Restricted, every field null.
export interface Spent {
  approved: { currency: string; amount: number }[]
  pending: { currency: string; amount: number }[]
  withheld: boolean
  failed: string | null
  expenses: { id: string | null; label: string | null; day: string | null; currency: string | null; total: number | null; status: string | null }[]
}
