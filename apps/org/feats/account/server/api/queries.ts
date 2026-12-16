import type { Query } from '@cella/org-db'

// The chart's and the books' published queries, each a view reading as
// its reader, `server/drivers/pg/017-queries.sql`, which a graft joining
// the account feat reads it through, never its tables, and the web shell
// serves as any query: a graft's read shows a record only to whoever
// reads it (architecture.md, "Queries in SQL", "Permission propagation").
export const queries: Record<string, Query> = {
  adopted_terms: {
    view: 'account.adopted_terms',
    by: [],
    columns: ['circle', 'id', 'policy', 'from', 'currency', 'share', 'minimum', 'instalments', 'delay', 'repayments', 'adopted', 'body', 'interest'],
    order: ['id'],
  },
  accounts: {
    view: 'account.accounts',
    by: [],
    columns: ['code', 'label', 'kind', 'parent', 'holder', 'cash', 'circle'],
    order: ['code'],
  },
  sheets: {
    view: 'account.sheets',
    by: [],
    columns: ['id', 'sheet', 'n', 'kind', 'label', 'side', 'adds', 'subtracts'],
    order: ['sheet', 'n'],
  },
  months: {
    view: 'account.months',
    by: [],
    columns: ['month', 'closed', 'circle'],
    order: ['month'],
  },
}
