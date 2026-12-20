import type { Columns, Guard } from '@cella/org-db'
import type { Closing } from '../../../shared/models/rules.ts'

// Where each field its rule's words name sits in account-returns' guard
// (`server/drivers/pg/001-account-returns.sql`): the distribution the
// payload names as `d`, and the first period of its year still open as
// `p`.
const columns: Columns<Closing> = {
  year: { sql: 'd.year' },
  month: { sql: 'p.month' },
}

// Every guard account-returns registers: its one, from its rule, SQL's
// alone.
export const guards = [
  { fn: 'account_returns.closed', on: ['returns:distribution:approve'], columns } satisfies Guard<Closing>,
]
