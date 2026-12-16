import type { Query } from '@cella/org-db'

// The queries the grafts joining membership read it through, each a view of
// `server/drivers/pg/` reading as its reader, never its tables: a graft's
// read shows a record only to whoever reads it (architecture.md,
// "Permission propagation").
export const queries: Record<string, Query> = {
  roster: {
    view: 'membership.roster',
    by: [],
    columns: ['circle', 'address', 'status', 'since', 'shares', 'invited', 'applied', 'suspended', 'reinstated', 'exited', 'exit'],
    order: ['address'],
  },
}
