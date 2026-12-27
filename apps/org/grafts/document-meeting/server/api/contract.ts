import type { Query } from '@cella/org-db'

// The views the document-meeting graft publishes in its analytical contract,
// `server/drivers/pg/analytics.sql`, each a query of its own: the analytics shell
// reads it, and the web shell serves it through the port (architecture/sql.md,
// "Analytical contracts").
export const contract: Record<string, Query> = {
  minuted: {
    view: 'document_meeting.minuted',
    published: true,
    by: [],
    columns: ['meeting', 'document', 'circle', 'document_circle'],
    order: [],
  },
}
