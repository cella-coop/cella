import type { Query } from '@cella/org-db'

// Each contact its reader reads, its id and its circle, as the view
// `contact.readable` reads it: a query the shell serves, and what a
// command loads one by.
export const readable: Query = {
  view: 'contact.readable',
  by: ['id'],
  columns: ['id', 'circle'],
  order: [],
}
