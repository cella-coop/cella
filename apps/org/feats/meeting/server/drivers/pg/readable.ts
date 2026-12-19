import type { Query } from '@cella/org-db'

// Each meeting its reader reads, its id and its circle, as the view
// `meeting.readable` reads it: a query the shell serves, and what a
// command loads one by.
export const readable: Query = {
  view: 'meeting.readable',
  by: ['id'],
  columns: ['id', 'circle'],
  order: [],
}
