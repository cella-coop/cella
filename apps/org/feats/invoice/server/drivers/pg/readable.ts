import type { Query } from '@cella/org-db'

// Each invoice its reader reads, its id and its circle, as the view
// `invoice.readable` reads it: a query the shell serves, and what a
// command loads one by.
export const readable: Query = {
  view: 'invoice.readable',
  by: ['id'],
  columns: ['id', 'circle'],
  order: [],
}
