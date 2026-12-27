import type { Query } from '@cella/org-db'

// The task feat's published query, a view reading as its reader,
// `server/drivers/pg/009-queries.sql`, which a graft joining the task
// feat reads it through, never its table, and the web shell serves as any
// query (architecture/package.md, "Queries in SQL", "Permission propagation").
export const queries: Record<string, Query> = {
  worklist: {
    view: 'task.worklist',
    by: [],
    columns: ['circle', 'id', 'title', 'status', 'priority', 'due', 'created', 'completed'],
    order: ['id'],
  },
}
