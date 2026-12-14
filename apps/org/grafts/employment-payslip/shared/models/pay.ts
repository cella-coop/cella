import type { State } from '@cella/org-payslip/models'

// A worker's pay on their page: their salary in force, in cents, and
// their payslips, the latest first.
export interface Pay {
  salary: number | null
  // The salary's currency, none where there is no salary.
  currency: string | null
  payslips: { id: string; month: string; currency: string; gross: number; net: number; state: State }[]
}
