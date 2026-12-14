import type { Guard } from '@cella/org-db'

// Every guard expense-membership registers (`server/drivers/pg/002-approved.sql`): its
// one, SQL's alone.
export const guards: Guard[] = [
  {
    fn: 'expense_membership.within',
    sqlOnly: 'authority and several records: the actor\'s approve-expense mandates on the verdict date, each budget against every expense they approved over its period, by expense_membership.allows, no SELECT CASE',
  },
]
