import type { Query } from '@cella/org-db'

// The queries the grafts joining returns read it through, each a view of
// `server/drivers/pg/` reading as its reader, never its tables: a graft's
// read shows a record only to whoever reads it (architecture.md,
// "Permission propagation").
export const queries: Record<string, Query> = {
  adopted_terms: {
    view: 'returns.adopted_terms',
    by: [],
    columns: ['circle', 'id', 'policy', 'from', 'salary', 'hours', 'equal', 'capital', 'adopted', 'interest', 'body'],
    order: ['id'],
  },
  drafted: {
    view: 'returns.drafted',
    by: [],
    columns: ['circle', 'id', 'year', 'currency', 'surplus', 'basis', 'approved', 'distributed', 'body'],
    order: ['id'],
  },
  allotted: {
    view: 'returns.allotted',
    by: ['distribution'],
    columns: ['circle', 'distribution', 'worker', 'basis', 'quantity', 'paid_in', 'amount'],
    order: ['worker', 'basis'],
  },
}
