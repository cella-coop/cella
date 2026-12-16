import type { Query } from '@cella/org-db'

// The queries the grafts joining account read it through, each a view of
// `server/drivers/pg/` reading as its reader, never its tables: a graft's
// read shows a record only to whoever reads it (architecture.md,
// "Permission propagation").
export const queries: Record<string, Query> = {
  adopted_terms: {
    view: 'account.adopted_terms',
    by: [],
    columns: ['circle', 'id', 'policy', 'from', 'currency', 'share', 'minimum', 'instalments', 'delay', 'repayments', 'adopted', 'body', 'interest'],
    order: ['id'],
  },
}
