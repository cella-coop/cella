import type { Query } from '@cella/org-db'

// The returns feat's published queries, each a view reading as its
// reader, `server/drivers/pg/013-queries.sql`, which a graft joining the
// returns feat reads it through, never its tables, and the web shell
// serves as any query: a graft's read shows a record only to whoever
// reads it (architecture/package.md, "Queries in SQL", "Permission propagation").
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
  booked: {
    view: 'returns.booked',
    by: [],
    columns: ['id', 'year', 'currency', 'surplus', 'distributed', 'circle'],
    order: ['id'],
  },
  split: {
    view: 'returns.split',
    by: ['distribution'],
    columns: ['distribution', 'kind', 'amount', 'circle'],
    order: ['kind'],
  },
  adopted: {
    view: 'returns.adopted',
    by: [],
    columns: ['id', 'applies', 'salary', 'hours', 'equal', 'capital', 'interest', 'adopted', 'circle'],
    order: ['id'],
  },
  statement: {
    view: 'returns.statement',
    by: [],
    columns: ['id', 'distribution', 'year', 'worker', 'circle', 'amount', 'salary', 'hours', 'equal'],
    order: ['id'],
  },
}
