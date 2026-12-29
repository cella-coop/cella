import type { Query } from '@cella/org-db'

// The views the account-membership-returns-transaction graft publishes in its analytical contract,
// `server/drivers/pg/analytics.sql`, each a query of its own: the analytics shell
// reads it, and the web shell serves it through the port (architecture/sql.md,
// "Analytical contracts").
export const contract: Record<string, Query> = {
  credits: {
    view: 'account_membership_returns_transaction.credits',
    published: true,
    by: [],
    columns: ['distribution', 'members', 'shares', 'amount', 'until', 'currency'],
    order: ['distribution'],
  },
  posted: {
    view: 'account_membership_returns_transaction.posted',
    published: true,
    by: [],
    columns: ['distribution', 'code', 'debit', 'credit'],
    order: ['distribution', 'code'],
  },
}
