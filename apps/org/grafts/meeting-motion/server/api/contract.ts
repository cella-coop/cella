import type { Query } from '@cella/org-db'

// The views the meeting-motion graft publishes in its analytical contract,
// `server/drivers/pg/analytics.sql`, each a query of its own: the analytics shell
// reads it, and the web shell serves it through the port (architecture/sql.md,
// "Analytical contracts").
export const contract: Record<string, Query> = {
  tablings: {
    view: 'meeting_motion.tablings',
    published: true,
    by: [],
    columns: ['item', 'meeting', 'motion', 'circle', 'motion_circle'],
    order: [],
  },
}
