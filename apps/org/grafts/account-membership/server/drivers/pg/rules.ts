import type { Columns, Guard } from '@cella/org-db'
import type { Freezing } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in account-membership's guards
// (`server/drivers/pg/001-account-membership.sql`): the member the payload names as
// `m`. A status is never null once the member is there, which the first
// rule holds, and compares with `=`.
const columns: Columns<Freezing> = {
  member: { sql: 'm.address' },
  status: { sql: 'm.status', notNull: true },
  exit: { sql: 'm.exit' },
}

// Every guard account-membership registers, each from rules.
export const guards: Guard<Freezing>[] = [
  { fn: 'account_membership.freezes', on: ['account:account:freeze'], columns },
  { fn: 'account_membership.freezes_own', on: ['account:own:freeze'], columns },
]
