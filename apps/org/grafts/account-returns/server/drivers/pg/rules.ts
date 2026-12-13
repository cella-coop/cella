import type { Guard } from '@cella/org-db'

// Every guard account-returns registers (`server/drivers/pg/001-account-returns.sql`):
// its one, SQL's alone.
export const guards: Guard[] = [
  {
    fn: 'account_returns.closed',
    sqlOnly: 'several records: every period of the distribution\'s year, each still open one a row its SELECT groups, no SELECT CASE',
  },
]
