import type { Query } from '@cella/org-db'

// The contact feat's published query, `contact.named`, a view of
// `server/drivers/pg/001-contact.sql` reading as its reader, which a graft
// joining the contact feat reads it through, never its table, and the web
// shell serves as any query (architecture/package.md, "Queries in SQL",
// "Permission propagation").
export const queries: Record<string, Query> = {
  named: {
    view: 'contact.named',
    by: [],
    columns: ['circle', 'id', 'kind', 'name', 'client', 'archived'],
    personal: ['name'],
    order: ['name'],
  },
}
