import type { Query } from '@cella/org-db'

// The views the meeting-membership graft publishes in its analytical contract,
// `server/drivers/pg/analytics.sql`, each a query of its own: the analytics shell
// reads it, and the web shell serves it through the port (architecture/sql.md,
// "Analytical contracts").
export const contract: Record<string, Query> = {
  attendance_marked: {
    view: 'meeting_membership.attendance_marked',
    published: true,
    by: [],
    columns: ['meeting', 'member', 'status', 'marked', 'circle', 'member_circle'],
    order: [],
  },
}
