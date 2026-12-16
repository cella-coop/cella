import type { Query } from '@cella/org-db'

// Each worker its reader reads, their address and their circle, as
// the view `employment.readable` reads it: a query the shell serves,
// and what a command loads one by.
export const readable: Query = {
  view: 'employment.readable',
  by: ['address'],
  columns: ['address', 'circle'],
  order: [],
}
