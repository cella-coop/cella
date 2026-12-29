import type { Query } from '@cella/org-db'

// The project feat's published queries, each a view reading as its
// reader, `server/drivers/pg/008-queries.sql` and `001-project.sql`'s
// progress, which a graft joining the project feat reads it through,
// never its tables, and the web shell serves as any query
// (architecture/package.md, "Queries in SQL", "Permission propagation").
export const queries: Record<string, Query> = {
  portfolio: {
    view: 'project.portfolio',
    by: [],
    columns: ['id', 'circle', 'title', 'started', 'due', 'currency', 'budget', 'archived'],
    order: ['id'],
  },
  phases: {
    view: 'project.phases',
    by: ['project'],
    columns: ['circle', 'project', 'n', 'title', 'due', 'completed'],
    order: ['project', 'n'],
  },
  progress: {
    view: 'project.progress',
    by: ['id'],
    columns: ['id', 'milestones', 'completed', 'next'],
    order: ['id'],
  },
}
