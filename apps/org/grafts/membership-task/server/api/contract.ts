import type { Query } from '@cella/org-db'

// The views the membership-task graft publishes in its analytical contract,
// `server/drivers/pg/analytics.sql`, each a query of its own: the analytics shell
// reads it, and the web shell serves it through the port (architecture/sql.md,
// "Analytical contracts").
export const contract: Record<string, Query> = {
  assignments: {
    view: 'membership_task.assignments',
    published: true,
    by: [],
    columns: ['task', 'member', 'circle', 'member_circle'],
    order: [],
  },
}
